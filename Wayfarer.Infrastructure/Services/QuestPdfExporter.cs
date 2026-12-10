using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using Wayfarer.Application.Abstractions;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Infrastructure.Services;

public class QuestPdfExporter : IPdfExporter
{
    private const string Forest = "#1e3b2e", Muted = "#5d6a60", Line = "#e6dfcd";

    static QuestPdfExporter() =>
        // Community licence: free below QuestPDF's revenue threshold. Review their terms before commercial use.
        QuestPDF.Settings.License = LicenseType.Community;

    public byte[] Render(TripDetailDto t, BudgetSummaryDto b) =>
        Document.Create(doc => doc.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.Margin(40);
            page.DefaultTextStyle(x => x.FontSize(10).FontColor("#1b2a22"));

            page.Header().Column(c =>
            {
                c.Item().Text(t.Name).FontSize(26).SemiBold().FontColor(Forest);
                c.Item().Text($"{t.DestinationName}, {t.Country}  ·  {t.StartDate:d MMM yyyy} to {t.EndDate:d MMM yyyy}  ·  {t.Travelers} traveler{(t.Travelers == 1 ? "" : "s")}")
                    .FontColor(Muted);
                c.Item().PaddingTop(6).LineHorizontal(1).LineColor(Line);
            });

            page.Content().PaddingVertical(14).Column(col =>
            {
                if (t.Members.Count > 1)
                    col.Item().PaddingBottom(6).Text("Travelling with " + string.Join(", ", t.Members.Select(m => m.DisplayName))).FontColor(Muted);

                foreach (var day in t.Days)
                {
                    col.Item().PaddingTop(12).Text($"Day {day.DayNumber}  ·  {day.Date:dddd d MMMM}" + (string.IsNullOrWhiteSpace(day.Title) ? "" : $"  ·  {day.Title}"))
                        .FontSize(13).SemiBold().FontColor(Forest);

                    if (day.Activities.Count == 0)
                    {
                        col.Item().PaddingTop(3).Text("Nothing planned yet.").Italic().FontColor(Muted);
                        continue;
                    }

                    col.Item().PaddingTop(3).Table(table =>
                    {
                        table.ColumnsDefinition(c => { c.ConstantColumn(78); c.RelativeColumn(); c.ConstantColumn(70); c.ConstantColumn(64); });
                        foreach (var a in day.Activities)
                        {
                            var time = a.StartTime is null ? "" : a.StartTime.Value.ToString("HH:mm") + (a.EndTime is null ? "" : "–" + a.EndTime.Value.ToString("HH:mm"));
                            table.Cell().Element(Cell).Text(time).FontColor(Muted);
                            table.Cell().Element(Cell).Column(x =>
                            {
                                x.Item().Text(a.Title).SemiBold();
                                if (!string.IsNullOrWhiteSpace(a.Notes)) x.Item().Text(a.Notes).FontColor(Muted).FontSize(9);
                                if (!string.IsNullOrWhiteSpace(a.BookingUrl)) x.Item().Text(a.BookingUrl).FontColor(Forest).FontSize(8);
                                if (a.AssignedToName is not null) x.Item().Text("Assigned to " + a.AssignedToName).FontColor(Muted).FontSize(9);
                            });
                            table.Cell().Element(Cell).Text(a.Type).FontColor(Muted);
                            table.Cell().Element(Cell).AlignRight().Text(a.EstimatedCost == 0 ? "" : $"{t.Currency} {a.EstimatedCost:N0}");
                        }
                    });
                }

                col.Item().PaddingTop(20).Text("Budget").FontSize(13).SemiBold().FontColor(Forest);
                col.Item().PaddingTop(3).Text($"Range {b.Currency} {b.BudgetMin:N0} to {b.BudgetMax:N0}  ·  Planned {b.PlannedTotal:N0}  ·  Spent {b.ActualTotal:N0}  ·  Itinerary estimate {b.ItineraryEstimate:N0}");
                col.Item().PaddingTop(4).Table(table =>
                {
                    table.ColumnsDefinition(c => { c.RelativeColumn(); c.ConstantColumn(90); c.ConstantColumn(90); });
                    table.Cell().Element(Cell).Text("Category").SemiBold();
                    table.Cell().Element(Cell).AlignRight().Text("Planned").SemiBold();
                    table.Cell().Element(Cell).AlignRight().Text("Spent").SemiBold();
                    foreach (var c in b.ByCategory.Where(x => x.Planned > 0 || x.Actual > 0))
                    {
                        table.Cell().Element(Cell).Text(c.Category);
                        table.Cell().Element(Cell).AlignRight().Text($"{c.Planned:N0}");
                        table.Cell().Element(Cell).AlignRight().Text($"{c.Actual:N0}");
                    }
                });
            });

            page.Footer().AlignCenter().Text(x =>
            {
                x.DefaultTextStyle(s => s.FontSize(8).FontColor(Muted));
                x.Span("Wayfarer  ·  page ");
                x.CurrentPageNumber();
                x.Span(" of ");
                x.TotalPages();
            });
        })).GeneratePdf();

    private static IContainer Cell(IContainer c) => c.BorderBottom(0.5f).BorderColor(Line).PaddingVertical(4).PaddingRight(4);
}
