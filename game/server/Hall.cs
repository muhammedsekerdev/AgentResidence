using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using System.Threading.Channels;

namespace AgentResidence.Online;

/// <param name="Code">The invitation code. Empty: everybody can come in.</param>
/// <param name="Salt">Makes the numbers for blocking. The same salt gives the same numbers tomorrow.</param>
public record HallOptions(string Code = "", int Most = 64, int PerAddress = 8, string Salt = "", IEnumerable<string>? Banned = null);

/// <summary>
/// The building: who is where, who may go in, and who hears whom. Everything lives in the memory only.
/// Nothing is written down, and a message goes only to the people who may see it.
/// </summary>
public sealed class Hall : IDisposable
{
    const string Plaza = "plaza", Lift = "lift", Floor = "floor";

    sealed class Person
    {
        public required WebSocket Socket;
        public required string Address;
        public int Id;
        public string Tag = "", Name = "", Company = "", Place = Plaza;
        public JsonObject Look = [], Stand = Start();
        public int On; // the floor where this person is, by the number of its owner
        public int Number; // the floor of the own company in the lift
        public bool Open, Jokes, Moved, In;
        public int Knocking; public long KnockedAt, SlappedAt = -99999;
        public readonly HashSet<int> Muted = [];
        public readonly HashSet<string> Blocked = [];
        public readonly Dictionary<string, long> Out = []; // people who were sent out, and when
        public readonly Dictionary<string, Bucket> Buckets = [];
        public int Wrong;
        public readonly Channel<(byte[] Data, bool Voice)> Mail = Channel.CreateBounded<(byte[], bool)>(new BoundedChannelOptions(400) { SingleReader = true, FullMode = BoundedChannelFullMode.Wait });
        public readonly CancellationTokenSource Gone = new();
        public double X => (double)Stand["x"]!; public double Z => (double)Stand["z"]!;
    }
    /// <summary>How many messages of one kind may come. It fills again with time.</summary>
    sealed class Bucket(double most, double perSecond)
    {
        double left = double.MaxValue; long at = Environment.TickCount64;
        public bool Take() { var now = Environment.TickCount64; left = Math.Min(most, left + (now - at) / 1000.0 * perSecond); at = now; if (left < 1) return false; left--; return true; }
    }
    static Bucket BucketFor(string kind) => kind switch { "move" => new(30, 20), "crew" => new(20, 12), "voice" => new(80, 60), "plan" => new(8, 1), _ => new(10, 3) };
    static JsonObject Start() => new() { ["x"] = 0, ["y"] = 0, ["z"] = 0, ["turn"] = 0, ["pose"] = "stand" };

    readonly HallOptions options;
    readonly Lock gate = new();
    readonly List<Person> people = [];
    readonly Dictionary<string, int> addresses = [];
    readonly Dictionary<string, (int Times, long At)> guesses = [];
    readonly HashSet<string> banned;
    readonly System.Threading.Timer clock;
    readonly byte[] salt;
    int next;

    public Hall(HallOptions options)
    {
        this.options = options;
        salt = options.Salt.Length > 0 ? Encoding.UTF8.GetBytes(options.Salt) : RandomNumberGenerator.GetBytes(32);
        banned = [.. options.Banned ?? []];
        clock = new System.Threading.Timer(_ => Tick(), null, 100, 100);
    }
    public int Count { get { lock (gate) return people.Count; } }
    /// <summary>For the person who runs the server: who is here now, and sending somebody away for good.</summary>
    public IReadOnlyList<(int Id, string Tag, string Name, string Company)> Who() { lock (gate) return [.. people.Select(p => (p.Id, p.Tag, p.Name, p.Company))]; }
    public string? Ban(int id) { lock (gate) { if (people.Find(p => p.Id == id) is not { } p) return null; banned.Add(p.Tag); Say(p, No("banned")); p.Mail.Writer.TryComplete(); return p.Tag; } }

    // ---------- one connection ----------
    /// <summary>Stays here as long as the person is connected.</summary>
    public async Task RunAsync(WebSocket socket, string address, CancellationToken stop)
    {
        lock (gate) { addresses.TryGetValue(address, out var n); if (n >= options.PerAddress) { socket.Abort(); return; } addresses[address] = n + 1; }
        var person = new Person { Socket = socket, Address = address };
        using var end = CancellationTokenSource.CreateLinkedTokenSource(stop, person.Gone.Token);
        var writing = WriteAsync(person, end.Token);
        try { await ReadAsync(person, end.Token); }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or IOException or ObjectDisposedException) { }
        finally
        {
            lock (gate) { Leave(person); if (--addresses[address] <= 0) addresses.Remove(address); }
            person.Mail.Writer.TryComplete();
            await Task.WhenAny(writing, Task.Delay(1000, CancellationToken.None)); // the last message still goes out
            person.Gone.Cancel(); socket.Abort(); socket.Dispose();
        }
    }
    async Task ReadAsync(Person p, CancellationToken stop)
    {
        var buffer = new byte[Wire.MostPlan + 1];
        using var hurry = CancellationTokenSource.CreateLinkedTokenSource(stop); hurry.CancelAfter(10_000); // say hello in ten seconds
        while (p.Socket.State == WebSocketState.Open)
        {
            var size = 0; ValueWebSocketReceiveResult got;
            do
            {
                got = await p.Socket.ReceiveAsync(buffer.AsMemory(size), p.In ? stop : hurry.Token); size += got.Count;
                if (got.MessageType == WebSocketMessageType.Close || size > (got.MessageType == WebSocketMessageType.Binary ? Wire.MostVoice : p.In ? Wire.MostPlan : Wire.MostText)) return;
            } while (!got.EndOfMessage);
            if (got.MessageType == WebSocketMessageType.Binary) { if (!p.In) return; Voice(p, buffer.AsSpan(0, size)); }
            else if (Wire.Clean(Wire.Up, buffer.AsMemory(0, size)) is not { } message || size > Wire.MostText && (string)message["type"]! is not ("plan" or "crew")) { if (++p.Wrong > 20 || !p.In) return; }
            else if (!p.In) { if (!Hello(p, message)) return; }
            else lock (gate) { if (p.Buckets.TryGetValue((string)message["type"]!, out var b) || p.Buckets.TryAdd((string)message["type"]!, b = BucketFor((string)message["type"]!))) if (b!.Take()) Hear(p, message); else if (++p.Wrong > 400) return; }
        }
    }
    static async Task WriteAsync(Person p, CancellationToken stop)
    {
        try { await foreach (var (data, voice) in p.Mail.Reader.ReadAllAsync(stop)) await p.Socket.SendAsync(data, voice ? WebSocketMessageType.Binary : WebSocketMessageType.Text, true, stop); if (p.Socket.State == WebSocketState.Open) await p.Socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, null, stop); }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or IOException or ObjectDisposedException or InvalidOperationException) { }
        p.Gone.Cancel();
    }
    static JsonObject No(string why) => new() { ["type"] = "no", ["why"] = why };
    static void Say(Person p, JsonObject message) => Say(p, Wire.Bytes(message));
    /// <summary>A game that does not read its messages any more is closed. Voice can get lost.</summary>
    static void Say(Person p, byte[] data) { if (!p.Mail.Writer.TryWrite((data, false))) p.Gone.Cancel(); }

    // ---------- coming in ----------
    bool Hello(Person p, JsonObject m)
    {
        lock (gate)
        {
            var refuse = (string why) => { Say(p, No(why)); return false; };
            if ((string?)m["type"] != "hello") return false;
            if ((int)m["version"]! != Wire.Version) return refuse("version");
            var now = Environment.TickCount64;
            if (guesses.TryGetValue(p.Address, out var g) && g.Times >= 5 && now - g.At < 600_000) return refuse("code");
            if (options.Code.Length > 0 && !CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(options.Code)), SHA256.HashData(Encoding.UTF8.GetBytes((string)m["code"]!)))) { if (guesses.Count > 5000) guesses.Clear(); guesses[p.Address] = (now - g.At < 600_000 ? g.Times + 1 : 1, now); return refuse("code"); }
            p.Tag = Convert.ToHexStringLower(HMACSHA256.HashData(salt, Encoding.UTF8.GetBytes((string)m["secret"]!)))[..16];
            if (banned.Contains(p.Tag)) return refuse("banned");
            if (people.Count >= options.Most) return refuse("full");
            var company = (string)m["company"]!; var key = Wire.KeyOf(company); if (key.Length < 2) return refuse("name");
            if (people.Any(q => Wire.KeyOf(q.Company) == key)) return refuse("name");
            do next = next % 65535 + 1; while (people.Any(q => q.Id == next));
            (p.Id, p.Name, p.Company, p.Look, p.Open, p.Jokes, p.In) = (next, (string)m["name"]!, company, (JsonObject)m["look"]!.DeepClone(), (bool)m["open"]!, (bool)m["jokes"]!, true);
            foreach (var tag in m["blocked"]!.AsArray()) p.Blocked.Add((string)tag!);
            p.Number = Enumerable.Range(1, 99).First(n => people.All(q => q.Number != n));
            people.Add(p); Say(p, new JsonObject { ["type"] = "welcome", ["id"] = p.Id }); Arrive(p, Plaza, 0, "go"); return true;
        }
    }
    void Leave(Person p)
    {
        if (!people.Remove(p)) return;
        foreach (var q in Near(p)) if (Sees(q, p)) Say(q, new JsonObject { ["type"] = "leave", ["id"] = p.Id });
        Quiet(p); foreach (var q in people) if (q.Knocking == p.Id) { q.Knocking = 0; Say(q, No("closed")); }
        foreach (var q in people.Where(q => q.Place == Floor && q.On == p.Id).ToList()) Arrive(q, Plaza, 0, "gone");
        Floors();
    }

    // ---------- places ----------
    static bool Together(Person a, Person b) => a.Place == b.Place && a.On == b.On && a.Place != Lift; // the lift is for one person
    static bool Sees(Person a, Person b) => !a.Blocked.Contains(b.Tag) && !b.Blocked.Contains(a.Tag);
    IEnumerable<Person> Near(Person p) => people.Where(q => q != p && Together(p, q));
    static JsonObject Card(Person p) { var m = new JsonObject { ["type"] = "enter", ["id"] = p.Id, ["tag"] = p.Tag, ["name"] = p.Name, ["company"] = p.Company, ["look"] = p.Look.DeepClone(), ["jokes"] = p.Jokes }; foreach (var (key, value) in p.Stand) m[key] = value!.DeepClone(); return m; }
    void Arrive(Person p, string place, int on, string why)
    {
        foreach (var q in Near(p)) if (Sees(q, p)) Say(q, new JsonObject { ["type"] = "leave", ["id"] = p.Id });
        (p.Place, p.On, p.Stand, p.Moved) = (place, on, Start(), false); Quiet(p);
        Say(p, new JsonObject { ["type"] = "place", ["to"] = place, ["floor"] = on, ["why"] = why });
        foreach (var q in Near(p)) if (Sees(q, p)) { Say(q, Card(p)); Say(p, Card(q)); }
        if (place == Floor && on != p.Id && people.Find(q => q.Id == on) is { } owner) Say(owner, new JsonObject { ["type"] = "visit", ["id"] = p.Id });
        Floors();
    }
    /// <summary>What the lift shows.</summary>
    void Floors()
    {
        foreach (var p in people)
        {
            var list = new JsonArray(); foreach (var q in people.OrderBy(q => q.Number)) if (Sees(p, q)) list.Add((JsonNode)new JsonObject { ["id"] = q.Id, ["company"] = q.Company, ["number"] = q.Number, ["open"] = q.Open, ["people"] = people.Count(r => r.Place == Floor && r.On == q.Id) });
            Say(p, new JsonObject { ["type"] = "floors", ["list"] = list });
        }
    }
    /// <summary>The person does not stand at a door any more.</summary>
    void Quiet(Person p) { if (p.Knocking == 0) return; if (people.Find(q => q.Id == p.Knocking) is { } owner) Say(owner, Knock(p, false)); p.Knocking = 0; }
    static JsonObject Knock(Person p, bool on) => new() { ["type"] = "knock", ["id"] = p.Id, ["name"] = p.Name, ["company"] = p.Company, ["look"] = p.Look.DeepClone(), ["on"] = on };

    // ---------- messages ----------
    void Hear(Person p, JsonObject m)
    {
        Person? Other() => people.Find(q => q.Id == (int)m["id"]! && q != p);
        var now = Environment.TickCount64;
        switch ((string)m["type"]!)
        {
            case "move": m.Remove("type"); p.Stand = m; p.Moved = true; break;
            case "go": Go(p, (string)m["to"]!, (int)m["floor"]!, now); break;
            case "door": p.Open = (bool)m["open"]!; if (p.Open) foreach (var q in people.Where(q => q.Knocking == p.Id).ToList()) { q.Knocking = 0; Arrive(q, Floor, p.Id, "go"); } Floors(); break;
            case "answer":
                if (Other() is not { } guest || guest.Knocking != p.Id) break; guest.Knocking = 0;
                if ((bool)m["yes"]!) Arrive(guest, Floor, p.Id, "go"); else Say(guest, No("answer")); break;
            case "kick": if (Other() is { Place: Floor } bad && bad.On == p.Id) { p.Out[bad.Tag] = now; Arrive(bad, Plaza, 0, "kick"); } break;
            case "mute": if (Other() is { } loud) { if ((bool)m["yes"]!) p.Muted.Add(loud.Id); else p.Muted.Remove(loud.Id); } break;
            case "block": if (Other() is { } other) Block(p, other, (bool)m["yes"]!); break;
            case "jokes": p.Jokes = (bool)m["yes"]!; foreach (var q in Near(p)) if (Sees(p, q)) Say(q, new JsonObject { ["type"] = "jokes", ["id"] = p.Id, ["yes"] = p.Jokes }); break;
            case "slap":
                if (Other() is not { } to || !Together(p, to) || !Sees(p, to)) break;
                if (!p.Jokes || !to.Jokes) { Say(p, No("jokes")); break; } if (Far(p, to) > 2.2) { Say(p, No("far")); break; } if (now - p.SlappedAt < 10_000) { Say(p, No("wait")); break; }
                p.SlappedAt = now; foreach (var q in people.Where(q => Together(p, q) && Sees(p, q) && Sees(to, q))) Say(q, new JsonObject { ["type"] = "slap", ["from"] = p.Id, ["to"] = to.Id }); break;
            case "plan": if (people.Find(q => q.Id == (int)m["to"]!) is { Place: Floor } visitor && visitor.On == p.Id && visitor != p) { m.Remove("to"); Say(visitor, m); } break;
            case "crew": { var data = Wire.Bytes(m); foreach (var q in people) if (q != p && q.Place == Floor && q.On == p.Id) Say(q, data); break; }
        }
    }
    static double Far(Person a, Person b) => Math.Sqrt((a.X - b.X) * (a.X - b.X) + (a.Z - b.Z) * (a.Z - b.Z));
    void Go(Person p, string to, int floor, long now)
    {
        if (to != Floor) { if (p.Place != to || p.Knocking != 0) Arrive(p, to, 0, "go"); return; }
        if (p.Place == Floor && p.On == floor) return;
        if (people.Find(q => q.Id == floor) is not { } owner || !Sees(p, owner)) { Say(p, No("closed")); return; }
        if (owner == p || owner.Open && !(owner.Out.TryGetValue(p.Tag, out var when) && now - when < 600_000)) { Arrive(p, Floor, owner.Id, "go"); return; }
        if (owner.Out.TryGetValue(p.Tag, out var sent) && now - sent < 600_000) { Say(p, No("wait")); return; }
        if (p.Place != Lift) return; // you knock from the lift
        Quiet(p); (p.Knocking, p.KnockedAt) = (owner.Id, now); Say(p, new JsonObject { ["type"] = "wait", ["floor"] = owner.Id }); Say(owner, Knock(p, true));
    }
    void Block(Person p, Person other, bool yes)
    {
        if (!yes) { p.Blocked.Remove(other.Tag); if (Together(p, other) && Sees(p, other)) { Say(p, Card(other)); Say(other, Card(p)); } Floors(); return; }
        if (Sees(p, other) && Together(p, other)) { Say(p, new JsonObject { ["type"] = "leave", ["id"] = other.Id }); Say(other, new JsonObject { ["type"] = "leave", ["id"] = p.Id }); }
        if (p.Blocked.Count < 200) p.Blocked.Add(other.Tag);
        if (other.Knocking == p.Id) { Quiet(other); Say(other, No("answer")); } if (p.Knocking == other.Id) { Quiet(p); Say(p, No("answer")); }
        if (other.Place == Floor && other.On == p.Id) Arrive(other, Plaza, 0, "kick"); else if (p.Place == Floor && p.On == other.Id) Arrive(p, Plaza, 0, "go"); else Floors();
    }

    /// <summary>Voice goes only to the people who stand near, and to nobody who does not want it. The first two bytes say who talks.</summary>
    void Voice(Person p, ReadOnlySpan<byte> sound)
    {
        lock (gate)
        {
            if (!p.Buckets.TryGetValue("voice", out var b)) p.Buckets["voice"] = b = BucketFor("voice"); if (!b.Take() || sound.Length == 0) return;
            var data = new byte[sound.Length + 2]; data[0] = (byte)p.Id; data[1] = (byte)(p.Id >> 8); sound.CopyTo(data.AsSpan(2));
            foreach (var q in Near(p)) if (Sees(p, q) && !q.Muted.Contains(p.Id) && Far(p, q) < Wire.Hearing && q.Mail.Reader.Count < 200) q.Mail.Writer.TryWrite((data, true));
        }
    }

    /// <summary>Ten times a second: everybody hears where the others went. Nobody waits longer than a minute at a door.</summary>
    void Tick()
    {
        lock (gate)
        {
            foreach (var p in people)
            {
                if (p.Knocking != 0 && Environment.TickCount64 - p.KnockedAt > 60_000) { Quiet(p); Say(p, No("busy")); }
                if (p.Place == Lift) continue; JsonArray? list = null;
                foreach (var q in people) if (q.Moved && q != p && Together(p, q) && Sees(p, q)) { var m = new JsonObject { ["id"] = q.Id }; foreach (var (key, value) in q.Stand) m[key] = value!.DeepClone(); (list ??= []).Add((JsonNode)m); }
                if (list is not null) Say(p, new JsonObject { ["type"] = "moves", ["list"] = list });
            }
            foreach (var p in people) p.Moved = false;
        }
    }
    public void Dispose() => clock.Dispose();
}
