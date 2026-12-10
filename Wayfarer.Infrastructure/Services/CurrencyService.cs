using Microsoft.Extensions.Options;
using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Infrastructure.Services;

public class CurrencyOptions
{
    public const string Section = "Currency";
    /// <summary>Units of each currency per 1 USD. Indicative rates: update them in configuration.</summary>
    public Dictionary<string, decimal> Rates { get; set; } = new() { ["USD"] = 1m };
}

public class CurrencyService(IOptions<CurrencyOptions> options) : ICurrencyService
{
    private static readonly Dictionary<string, string> Names = new()
    {
        ["USD"] = "US dollar", ["EUR"] = "Euro", ["GBP"] = "British pound", ["MAD"] = "Moroccan dirham",
        ["JPY"] = "Japanese yen", ["CAD"] = "Canadian dollar", ["AUD"] = "Australian dollar",
        ["CHF"] = "Swiss franc", ["AED"] = "UAE dirham", ["TRY"] = "Turkish lira"
    };

    private readonly Dictionary<string, decimal> _rates = options.Value.Rates
        .Where(r => r.Value > 0).ToDictionary(r => r.Key.ToUpperInvariant(), r => r.Value);

    public bool IsSupported(string code) => !string.IsNullOrWhiteSpace(code) && _rates.ContainsKey(code.ToUpperInvariant());

    public decimal Convert(decimal amount, string from, string to)
    {
        from = from.ToUpperInvariant(); to = to.ToUpperInvariant();
        if (from == to) return amount;
        if (!_rates.TryGetValue(from, out var f) || !_rates.TryGetValue(to, out var t))
            throw new BadRequestException("That currency isn’t supported.");
        return amount / f * t;
    }

    public IReadOnlyList<CurrencyDto> All() => _rates.OrderBy(r => r.Key).Select(r => new CurrencyDto
    {
        Code = r.Key, Name = Names.GetValueOrDefault(r.Key, r.Key), PerUsd = r.Value
    }).ToList();
}
