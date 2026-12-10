using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Exceptions;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Api.Controllers;

[ApiController, Authorize]
public class BudgetController(IBudgetService budget) : ControllerBase
{
    [HttpGet("api/trips/{id:guid}/budget")]
    public async Task<ActionResult<BudgetSummaryDto>> Get(Guid id, [FromQuery] string? currency, CancellationToken ct) => Ok(await budget.GetAsync(id, User.GetUserId(), currency, ct));

    [HttpPost("api/trips/{id:guid}/budget/items")]
    public async Task<IActionResult> Add(Guid id, BudgetItemRequest r, CancellationToken ct) { await budget.AddAsync(id, User.GetUserId(), r, ct); return NoContent(); }

    [HttpPut("api/trips/{id:guid}/budget/items/{itemId:guid}")]
    public async Task<IActionResult> Update(Guid id, Guid itemId, BudgetItemRequest r, CancellationToken ct) { await budget.UpdateAsync(id, itemId, User.GetUserId(), r, ct); return NoContent(); }

    [HttpDelete("api/trips/{id:guid}/budget/items/{itemId:guid}")]
    public async Task<IActionResult> Delete(Guid id, Guid itemId, CancellationToken ct) { await budget.DeleteAsync(id, itemId, User.GetUserId(), ct); return NoContent(); }
}

[ApiController, AllowAnonymous, Route("api/shared")]
public class SharedController(ITripService trips, IBudgetService budget) : ControllerBase
{
    [HttpGet("{token}")] public async Task<ActionResult<TripDetailDto>> Trip(string token, CancellationToken ct) => Ok(await trips.GetSharedAsync(token, ct));
    [HttpGet("{token}/budget")] public async Task<ActionResult<BudgetSummaryDto>> Budget(string token, CancellationToken ct) => Ok(await budget.GetSharedAsync(token, ct));
}

[ApiController, Route("api/currencies")]
public class CurrenciesController(ICurrencyService fx) : ControllerBase
{
    [HttpGet] public ActionResult<IReadOnlyList<CurrencyDto>> All() => Ok(fx.All());
}

[ApiController, Authorize, Route("api/dashboard")]
public class DashboardController(IDashboardService dashboard) : ControllerBase
{
    [HttpGet] public async Task<ActionResult<DashboardDto>> Get(CancellationToken ct) => Ok(await dashboard.GetAsync(User.GetUserId(), ct));
}

[ApiController, Authorize, Route("api/profile")]
public class ProfileController(IProfileService profile, IWebHostEnvironment env) : ControllerBase
{
    private const long MaxBytes = 2 * 1024 * 1024;

    [HttpGet] public async Task<ActionResult<ProfileDto>> Get(CancellationToken ct) => Ok(await profile.GetAsync(User.GetUserId(), ct));

    [HttpPut] public async Task<ActionResult<ProfileDto>> Update(UpdateProfileRequest r, CancellationToken ct) => Ok(await profile.UpdateAsync(User.GetUserId(), r, ct));

    [HttpPost("photo"), RequestSizeLimit(MaxBytes + 4096)]
    public async Task<ActionResult<ProfileDto>> Photo(IFormFile file, CancellationToken ct)
    {
        if (file is null || file.Length == 0) throw new BadRequestException("Choose an image to upload.");
        if (file.Length > MaxBytes) throw new BadRequestException("The image must be 2 MB or smaller.");

        // Decide the type from the file's own bytes, not from the name or content type the client claims.
        var head = new byte[12];
        await using (var s = file.OpenReadStream()) { _ = await s.ReadAsync(head, ct); }
        var ext = head[0] == 0xFF && head[1] == 0xD8 ? ".jpg"
                : head[0] == 0x89 && head[1] == 0x50 && head[2] == 0x4E && head[3] == 0x47 ? ".png"
                : head[0] == 0x52 && head[1] == 0x49 && head[2] == 0x46 && head[3] == 0x46 && head[8] == 0x57 && head[9] == 0x45 ? ".webp"
                : throw new BadRequestException("Use a JPG, PNG or WebP image.");

        var dir = Path.Combine(env.ContentRootPath, "uploads");
        Directory.CreateDirectory(dir);
        var name = $"{User.GetUserId():N}-{Guid.NewGuid():N}{ext}";
        await using (var fs = System.IO.File.Create(Path.Combine(dir, name))) await file.CopyToAsync(fs, ct);

        await profile.SetPhotoAsync(User.GetUserId(), $"{Request.Scheme}://{Request.Host}/uploads/{name}", ct);
        return Ok(await profile.GetAsync(User.GetUserId(), ct));
    }
}
