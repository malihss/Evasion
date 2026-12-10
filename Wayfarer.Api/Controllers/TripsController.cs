using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Wayfarer.Application.Abstractions;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Api.Controllers;

[ApiController, Authorize, Route("api/trips")]
public class TripsController(ITripService trips, IExportService export) : ControllerBase
{
    [HttpGet] public async Task<ActionResult<List<TripSummaryDto>>> List(CancellationToken ct) => Ok(await trips.ListAsync(User.GetUserId(), ct));

    [HttpPost] public async Task<ActionResult<TripDetailDto>> Create(TripRequest r, CancellationToken ct) => Ok(await trips.CreateAsync(User.GetUserId(), r, ct));

    [HttpGet("{id:guid}")] public async Task<ActionResult<TripDetailDto>> Get(Guid id, CancellationToken ct) => Ok(await trips.GetAsync(id, User.GetUserId(), ct));

    [HttpPut("{id:guid}")] public async Task<ActionResult<TripDetailDto>> Update(Guid id, TripRequest r, CancellationToken ct) => Ok(await trips.UpdateAsync(id, User.GetUserId(), r, ct));

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct) { await trips.DeleteAsync(id, User.GetUserId(), ct); return NoContent(); }

    [HttpPut("{id:guid}/days/{dayId:guid}")]
    public async Task<IActionResult> UpdateDay(Guid id, Guid dayId, DayRequest r, CancellationToken ct) { await trips.UpdateDayAsync(id, dayId, User.GetUserId(), r, ct); return NoContent(); }

    [HttpPost("{id:guid}/days/{dayId:guid}/activities")]
    public async Task<ActionResult<ActivityDto>> AddActivity(Guid id, Guid dayId, ActivityRequest r, CancellationToken ct) => Ok(await trips.AddActivityAsync(id, dayId, User.GetUserId(), r, ct));

    [HttpPut("{id:guid}/days/{dayId:guid}/order")]
    public async Task<IActionResult> Reorder(Guid id, Guid dayId, ReorderRequest r, CancellationToken ct) { await trips.ReorderAsync(id, dayId, User.GetUserId(), r, ct); return NoContent(); }

    [HttpPut("{id:guid}/activities/{activityId:guid}")]
    public async Task<ActionResult<ActivityDto>> UpdateActivity(Guid id, Guid activityId, ActivityRequest r, CancellationToken ct) => Ok(await trips.UpdateActivityAsync(id, activityId, User.GetUserId(), r, ct));

    [HttpDelete("{id:guid}/activities/{activityId:guid}")]
    public async Task<IActionResult> DeleteActivity(Guid id, Guid activityId, CancellationToken ct) { await trips.DeleteActivityAsync(id, activityId, User.GetUserId(), ct); return NoContent(); }

    [HttpPost("{id:guid}/activities/{activityId:guid}/vote")]
    public async Task<ActionResult<ActivityDto>> Vote(Guid id, Guid activityId, CancellationToken ct) => Ok(await trips.ToggleVoteAsync(id, activityId, User.GetUserId(), ct));

    [HttpPut("{id:guid}/share")]
    public async Task<ActionResult<ShareDto>> EnableShare(Guid id, CancellationToken ct) => Ok(new ShareDto { Token = await trips.EnableShareAsync(id, User.GetUserId(), ct) });

    [HttpDelete("{id:guid}/share")]
    public async Task<IActionResult> DisableShare(Guid id, CancellationToken ct) { await trips.DisableShareAsync(id, User.GetUserId(), ct); return NoContent(); }

    [HttpGet("{id:guid}/export")]
    public async Task<IActionResult> Export(Guid id, CancellationToken ct)
    {
        var (bytes, name) = await export.ExportAsync(id, User.GetUserId(), ct);
        return File(bytes, "application/pdf", name);
    }
}
