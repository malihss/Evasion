using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Wayfarer.Application.Abstractions;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Api.Controllers;

[ApiController, Route("api/destinations")]
public class DestinationsController(IDestinationService destinations) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<List<DestinationSummaryDto>>> Search([FromQuery] DestinationFilter filter, CancellationToken ct) =>
        Ok(await destinations.SearchAsync(filter, User.TryGetUserId(), ct));

    [HttpGet("trending")]
    public async Task<ActionResult<List<DestinationSummaryDto>>> Trending(CancellationToken ct) =>
        Ok(await destinations.GetTrendingAsync(User.TryGetUserId(), ct));

    [HttpGet("{slug}")]
    public async Task<ActionResult<DestinationDetailDto>> Get(string slug, CancellationToken ct) =>
        Ok(await destinations.GetBySlugAsync(slug, User.TryGetUserId(), ct));

    [Authorize, HttpGet("saved")]
    public async Task<ActionResult<List<DestinationSummaryDto>>> Saved(CancellationToken ct) =>
        Ok(await destinations.GetSavedAsync(User.GetUserId(), ct));

    [Authorize, HttpPut("{id:guid}/save")]
    public async Task<IActionResult> Save(Guid id, CancellationToken ct)
    {
        await destinations.SaveAsync(User.GetUserId(), id, ct);
        return NoContent();
    }

    [Authorize, HttpDelete("{id:guid}/save")]
    public async Task<IActionResult> Unsave(Guid id, CancellationToken ct)
    {
        await destinations.UnsaveAsync(User.GetUserId(), id, ct);
        return NoContent();
    }
}
