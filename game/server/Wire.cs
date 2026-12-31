using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace AgentResidence.Online;

/// <summary>
/// Everything that can go over the network, in two lists. The game and the server both use it: a message is
/// built again from its list, field by field, before it goes out and after it comes in. What is not here has no way out.
/// </summary>
public static partial class Wire
{
    public const int Version = 2, MostText = 4096, MostPlan = 65536, MostVoice = 1000;
    public const float Hearing = 14;

    /// <summary>One field: its name, and a test that gives back a clean value, or null when it is wrong.</summary>
    public sealed record Field(string Name, string About, Func<JsonElement, JsonNode?> Clean, bool Optional = false);

    static Field Whole(string name, int from, int to) => new(name, $"whole number {from} to {to}", e => e.ValueKind == JsonValueKind.Number && e.TryGetInt32(out var v) && v >= from && v <= to ? JsonValue.Create(v) : null);
    static Field Number(string name, double from, double to) => new(name, $"number {from} to {to}", e => e.ValueKind == JsonValueKind.Number && e.TryGetDouble(out var v) && v >= from && v <= to ? JsonValue.Create(Math.Round(v, 2)) : null);
    static Field Yes(string name) => new(name, "yes or no", e => e.ValueKind is JsonValueKind.True or JsonValueKind.False ? JsonValue.Create(e.GetBoolean()) : null);
    static Field Word(string name, params string[] words) => new(name, "one of: " + string.Join(", ", words), e => e.ValueKind == JsonValueKind.String && Array.IndexOf(words, e.GetString()) is >= 0 and var i ? JsonValue.Create(words[i]) : null);
    static Field Pattern(string name, string about, Regex test) => new(name, about, e => e.ValueKind == JsonValueKind.String && e.GetString() is { } s && test.IsMatch(s) ? JsonValue.Create(s) : null);
    static Field Color(string name) => Pattern(name, "color", ColorTest());
    static Field Typed(string name) => new(name, "text that the person typed as a name, 2 to 24 letters", e => e.ValueKind == JsonValueKind.String && NameOf(e.GetString()!) is { } s ? JsonValue.Create(s) : null);
    static Field Tag(string name) => Pattern(name, "number of a person for blocking", TagTest());
    static Field Item(string name, params Field[] fields) => new(name, "group: " + string.Join(", ", fields.Select(f => f.Name)), e => Build(fields, e));
    static Field List(string name, int most, params Field[] fields) => new(name, $"list, at most {most}: " + string.Join(", ", fields.Select(f => f.Name)), e =>
    {
        if (e.ValueKind != JsonValueKind.Array || e.GetArrayLength() > most) return null;
        var all = new JsonArray();
        foreach (var one in e.EnumerateArray()) { if (Build(fields, one) is not { } clean) return null; all.Add((JsonNode)clean); }
        return all;
    });
    static Field Maybe(Field field) => field with { Optional = true };

    // The same words as in looks.js, office.js, things.js and people.js. A test compares them.
    static readonly Field Look = Item("look",
        Word("gender", "kadin", "erkek"), Whole("height", 145, 205), Whole("weight", 40, 150), Word("mood", "sakin", "neseli", "ciddi", "enerjik"),
        Word("hair", "uzun", "perde", "kut", "topuz", "atkuyrugu", "kisa", "kivircik", "cokkisa", "kel", "basortusu"),
        Word("hairColor", "siyah", "koyu", "kahve", "kumral", "kumralsari", "sari", "kizil", "kir"), Word("skin", "acik", "bugday", "esmer", "koyu"),
        Word("eyes", "kahve", "koyukahve", "ela", "yesil", "mavi", "siyah"), Word("outfit", "ceket", "kazak", "gomlek"),
        Word("color", "lacivert", "hardal", "bordo", "yesil", "gri", "siyah", "krem", "mavi", "beyaz"), Maybe(Word("trousers", "siyah", "lacivert", "gri", "bej")),
        Word("beard", "yok", "kirli", "sakal", "biyik"), Yes("glasses"), Whole("seed", 0, 99999));
    static readonly string[] Poses = ["stand", "walk", "run", "sit", "type", "explain", "crouch"];
    static readonly Field[] Stand = [Number("x", -400, 400), Number("y", 0, 10), Number("z", -400, 400), Number("turn", -4, 7), Word("pose", Poses)];
    static readonly Field Person = Whole("id", 1, 65535);
    static readonly Field[] Plan =
    [
        List("offices", 64, Whole("slot", 0, 63), Yes("hidden"), Maybe(Word("kind", "books", "strategy", "learning", "shop", "data", "studio")), Maybe(Color("accent")), Maybe(Word("floor", "oak", "walnut", "carpet")), Maybe(Whole("desks", 4, 11))),
        List("workers", 200, Whole("n", 0, 999), Whole("slot", -1, 63), Word("desk", "chief", "manager", "w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "w9", "w10", "w11"), Look),
        List("things", 60, Word("kind", "tv", "walltv", "sofa", "armchair", "chair", "stool", "table", "lowtable", "tea", "shelf", "lamp", "plant", "tree", "rug", "picture", "map"), Whole("slot", -2, 63), Whole("color", 0, 20), Number("x", -400, 400), Number("y", 0, 4), Number("z", -400, 400), Number("turn", -4, 7)),
    ];
    static readonly Field[] Crew = [List("list", 200, Whole("n", 0, 999), Number("x", -400, 400), Number("z", -400, 400), Number("turn", -400, 400), Word("pose", Poses))];

    /// <summary>From a game to the server.</summary>
    public static readonly IReadOnlyDictionary<string, Field[]> Up = new Dictionary<string, Field[]>
    {
        ["hello"] = [Whole("version", 1, 999), Typed("name"), Typed("company"), Look, Yes("open"), Yes("jokes"), Pattern("code", "invitation code", CodeTest()), Pattern("secret", "random number of this computer", SecretTest()), new("blocked", "list of blocked people, at most 200", Tags)],
        ["move"] = Stand,
        ["go"] = [Word("to", "plaza", "lift", "floor"), Whole("floor", 0, 65535)],
        ["plan"] = [Whole("to", 1, 65535), .. Plan],
        ["crew"] = Crew,
        ["answer"] = [Person, Yes("yes")],
        ["door"] = [Yes("open")],
        ["jokes"] = [Yes("yes")],
        ["kick"] = [Person],
        ["mute"] = [Person, Yes("yes")],
        ["block"] = [Person, Yes("yes")],
        ["slap"] = [Person],
    };
    /// <summary>From the server to a game.</summary>
    public static readonly IReadOnlyDictionary<string, Field[]> Down = new Dictionary<string, Field[]>
    {
        ["welcome"] = [Person],
        ["no"] = [Word("why", "version", "code", "full", "name", "banned", "busy", "wait", "closed", "answer", "far", "jokes")],
        ["floors"] = [List("list", 64, Person, Typed("company"), Whole("number", 1, 99), Yes("open"), Whole("people", 0, 99))],
        ["place"] = [Word("to", "plaza", "lift", "floor"), Whole("floor", 0, 65535), Word("why", "go", "kick", "gone")],
        ["enter"] = [Person, Tag("tag"), Typed("name"), Typed("company"), Look, Yes("jokes"), .. Stand],
        ["jokes"] = [Person, Yes("yes")],
        ["leave"] = [Person],
        ["moves"] = [List("list", 64, [Person, .. Stand])],
        ["wait"] = [Whole("floor", 1, 65535)],
        ["knock"] = [Person, Typed("name"), Typed("company"), Look, Yes("on")],
        ["visit"] = [Person],
        ["plan"] = Plan,
        ["crew"] = Crew,
        ["slap"] = [Whole("from", 1, 65535), Whole("to", 1, 65535)],
    };

    /// <summary>Builds the message again from its list. Fields that are not in the list are left out. A wrong field makes the whole message wrong.</summary>
    public static JsonObject? Clean(IReadOnlyDictionary<string, Field[]> list, JsonElement message)
    {
        if (message.ValueKind != JsonValueKind.Object || !message.TryGetProperty("type", out var type) || type.ValueKind != JsonValueKind.String || !list.TryGetValue(type.GetString()!, out var fields)) return null;
        if (Build(fields, message) is not { } clean) return null;
        clean.Insert(0, "type", type.GetString()); return clean;
    }
    public static JsonObject? Clean(IReadOnlyDictionary<string, Field[]> list, ReadOnlyMemory<byte> text)
    {
        try { using var read = JsonDocument.Parse(text, new JsonDocumentOptions { MaxDepth = 6 }); return Clean(list, read.RootElement); } catch (JsonException) { return null; }
    }
    public static byte[] Bytes(JsonObject message) => Encoding.UTF8.GetBytes(message.ToJsonString(plain));
    static readonly JsonSerializerOptions plain = new() { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }; // names stay readable

    static JsonObject? Build(Field[] fields, JsonElement from)
    {
        if (from.ValueKind != JsonValueKind.Object) return null;
        var clean = new JsonObject();
        foreach (var f in fields)
            if (!from.TryGetProperty(f.Name, out var value) || value.ValueKind == JsonValueKind.Null) { if (!f.Optional) return null; }
            else if (f.Clean(value) is { } good) clean[f.Name] = good;
            else return null;
        return clean;
    }
    static JsonArray? Tags(JsonElement e)
    {
        if (e.ValueKind != JsonValueKind.Array || e.GetArrayLength() > 200) return null;
        var all = new JsonArray();
        foreach (var one in e.EnumerateArray()) { if (one.ValueKind != JsonValueKind.String || !TagTest().IsMatch(one.GetString()!)) return null; all.Add(one.GetString()); }
        return all;
    }

    /// <summary>A name that a person typed, or null. Invisible letters and signs that change the direction of the text are refused.</summary>
    public static string? NameOf(string text)
    {
        if (text.Length > 60) return null;
        try { text = Spaces().Replace(text.Trim(), " ").Normalize(NormalizationForm.FormC); } catch (ArgumentException) { return null; }
        return text.Length is >= 2 and <= 24 && NameTest().IsMatch(text) ? text : null;
    }
    /// <summary>Two names that look nearly the same have the same key: "Közcan" and "koz can".</summary>
    public static string KeyOf(string name)
    {
        var key = new StringBuilder();
        foreach (var c in name.ToLowerInvariant().Normalize(NormalizationForm.FormKD)) if (char.IsLetterOrDigit(c)) key.Append(c == 'ı' ? 'i' : c);
        return key.ToString();
    }

    [GeneratedRegex(@"^[\p{L}\p{N}][\p{L}\p{M}\p{N} .\-_'&]*\z")] private static partial Regex NameTest();
    [GeneratedRegex(@" +")] private static partial Regex Spaces();
    [GeneratedRegex(@"^#[0-9a-fA-F]{6}\z")] private static partial Regex ColorTest();
    [GeneratedRegex(@"^[0-9a-f]{16}\z")] private static partial Regex TagTest();
    [GeneratedRegex(@"^[0-9a-f]{64}\z")] private static partial Regex SecretTest();
    [GeneratedRegex(@"^[\p{L}\p{N}\-]{0,24}\z")] private static partial Regex CodeTest();
}
