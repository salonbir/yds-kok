using System.Security.Cryptography;
using System.Text;
using YdsApp.Domain.Content;

namespace YdsApp.Api;

/// <summary>
/// Finds the English recording of a word or sentence. The file name is a hash of the text itself, so when a
/// reviewer edits a sentence its old recording stops matching, instead of saying something else than the screen.
/// Files are made by tools/record_audio.py, which must build the same names.
/// </summary>
public sealed class AudioCatalog
{
    private readonly HashSet<string> files;

    public AudioCatalog(IWebHostEnvironment environment)
    {
        var directory = Path.Combine(environment.WebRootPath ?? "", "audio");
        files = Directory.Exists(directory) ? [.. Directory.EnumerateFiles(directory, "*.mp3").Select(f => Path.GetFileName(f))] : [];
    }

    // The part of speech matters: "PROject" is a noun, "proJECT" a verb.
    public string? FindWord(Word word) => Find($"{word.PartOfSpeech.ToString().ToLowerInvariant()}|{word.Lemma}");

    public string? FindSentence(string text) => Find(text);

    public static string FileName(string text) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..20] + ".mp3";

    private string? Find(string text) => FileName(text) is var name && files.Contains(name) ? $"/audio/{name}" : null;
}
