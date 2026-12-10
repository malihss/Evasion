using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Infrastructure.Persistence;
using Wayfarer.Infrastructure.Services;
using Wayfarer.Shared.Dtos;
namespace Wayfarer.Api.Controllers;
[ApiController,Authorize,Route("api/community")]
public class CommunityController(MarketDb db,WayfarerDbContext users,MarketService market):ControllerBase
{
    private Guid Me=>User.GetUserId();
    private Task<bool> Blocked(Guid a,Guid b)=>db.Blocks.AnyAsync(x=>(x.UserId==a&&x.BlockedId==b)||(x.UserId==b&&x.BlockedId==a));
    [AllowAnonymous,HttpGet("posts")]public async Task<object> Posts(){
        var me=User.TryGetUserId();return await db.Posts.Where(p=>!p.Hidden&&!db.Blocks.Any(b=>(b.UserId==me&&b.BlockedId==p.AuthorId)||(b.UserId==p.AuthorId&&b.BlockedId==me))).OrderByDescending(p=>p.Date).Take(200).ToListAsync();
    }
    [HttpPost("posts")]public async Task<IActionResult> Post(PostInput r){
        var curated=!string.IsNullOrWhiteSpace(r.Slug)?await users.Destinations.Where(x=>x.Slug==r.Slug).Select(x=>new{x.Name,x.Country}).FirstOrDefaultAsync():null;
        var place=(r.Place??"").Trim();
        if((curated==null&&place.Length<2)||r.Date==default)throw new BadRequestException("Choose a destination and date.");
        var image=r.Image is { } i&&Uri.TryCreate(i,UriKind.Absolute,out var u)&&u.Scheme=="https"&&(u.Host=="wikimedia.org"||u.Host.EndsWith(".wikimedia.org"))?i:null;
        var lat=r.Lat is >= -90 and <= 90?r.Lat:null;var lon=r.Lon is >= -180 and <= 180?r.Lon:null;
        db.Posts.Add(new TravelPost{AuthorId=Me,Author=User.FindFirst("name")?.Value??"Traveler",Slug=curated!=null?r.Slug!:"",Place=curated?.Name??place,Country=curated?.Country??(r.Country??"").Trim(),Image=curated!=null?null:image,Lat=lat,Lon=lon,Kind=r.Kind,Body=r.Body,Title=r.Title,Date=r.Date,Budget=r.Budget});await db.SaveChangesAsync();return NoContent();
    }
    /// <summary>Public traveler profile: name, photo, member since and their visible posts.</summary>
    [AllowAnonymous,HttpGet("travelers/{id:guid}")]public async Task<IActionResult> Traveler(Guid id){
        var u=await users.Users.Where(x=>x.Id==id).Select(x=>new{x.Id,x.DisplayName,x.PhotoUrl,x.CreatedAt,Style=x.Preference!=null?x.Preference.PreferredStyle:null,Interests=x.Preference!=null?x.Preference.Interests:null}).FirstOrDefaultAsync();
        if(u==null)return NotFound();
        var me=User.TryGetUserId();
        if(me!=null&&await Blocked(me.Value,id))return NotFound();
        var posts=await db.Posts.Where(p=>p.AuthorId==id&&!p.Hidden).OrderByDescending(p=>p.Date).Take(30).ToListAsync();
        var joined=await db.Applications.CountAsync(a=>a.TravelerId==id&&a.Accepted);
        return Ok(new{u.Id,name=u.DisplayName,photo=u.PhotoUrl,memberSince=u.CreatedAt,style=u.Style?.ToString(),interests=u.Interests??new List<string>(),stories=posts.Count(p=>p.Kind=="Story"),companions=posts.Count(p=>p.Kind=="Companion"),tripsJoined=joined,posts});
    }
    [HttpPost("posts/{id:guid}/join")]public async Task<IActionResult> Join(Guid id){
        var p=await db.Posts.FindAsync(id);if(p==null||p.Hidden||p.Kind!="Companion"||p.AuthorId==Me||await Blocked(Me,p.AuthorId))throw new BadRequestException("This trip is unavailable.");
        if(!await db.Applications.AnyAsync(x=>x.PostId==id&&x.TravelerId==Me)){db.Applications.Add(new JoinApplication{PostId=id,TravelerId=Me,Name=User.FindFirst("name")?.Value??"Traveler"});await db.SaveChangesAsync();}return NoContent();
    }
    private IQueryable<JoinApplication> MyRequests()=>db.Applications.Where(a=>db.Posts.Any(p=>p.Id==a.PostId&&!p.Hidden&&(p.AuthorId==Me||a.TravelerId==Me)&&!db.Blocks.Any(b=>(b.UserId==p.AuthorId&&b.BlockedId==a.TravelerId)||(b.UserId==a.TravelerId&&b.BlockedId==p.AuthorId))));
    [HttpGet("requests")]public async Task<object> Requests()=>await MyRequests().Join(db.Posts,a=>a.PostId,p=>p.Id,(a,p)=>new{a.Id,a.Name,a.Accepted,p.Title,host=p.AuthorId==Me}).ToListAsync();
    [HttpPost("requests/{id:guid}/accept")]public async Task<IActionResult> Accept(Guid id){var a=await MyRequests().FirstOrDefaultAsync(a=>a.Id==id&&db.Posts.Any(p=>p.Id==a.PostId&&p.AuthorId==Me))??throw new ForbiddenException("Host approval required.");a.Accepted=true;await db.SaveChangesAsync();return NoContent();}
    private async Task RequireChat(Guid id){if(!await MyRequests().AnyAsync(x=>x.Id==id&&x.Accepted))throw new ForbiddenException("Chat requires mutual acceptance.");}
    [HttpGet("requests/{id:guid}/messages")]public async Task<object> Chat(Guid id){await RequireChat(id);return await db.Messages.Where(x=>x.ApplicationId==id).OrderBy(x=>x.Created).Select(x=>new{x.Body,mine=x.SenderId==Me}).ToListAsync();}
    [HttpPost("requests/{id:guid}/messages")]public async Task<IActionResult> Send(Guid id,TextInput r){await RequireChat(id);db.Messages.Add(new TravelMessage{ApplicationId=id,SenderId=Me,Body=r.Text});await db.SaveChangesAsync();return NoContent();}
    [HttpPost("posts/{id:guid}/report")]public async Task<IActionResult> Report(Guid id,TextInput r){if(!await db.Posts.AnyAsync(x=>x.Id==id))return NotFound();db.Reports.Add(new ModerationReport{ReporterId=Me,PostId=id,Reason=r.Text});await db.SaveChangesAsync();return NoContent();}
    [HttpPost("block/{id:guid}")]public async Task<IActionResult> Block(Guid id){if(id==Me||!await users.Users.AnyAsync(x=>x.Id==id))return BadRequest();if(!await db.Blocks.AnyAsync(x=>x.UserId==Me&&x.BlockedId==id)){db.Blocks.Add(new TravelerBlock{UserId=Me,BlockedId=id});await db.SaveChangesAsync();}return NoContent();}
    [HttpPost("moderate/{id:guid}")]public async Task<IActionResult> Moderate(Guid id){await market.Require(Me,"Admin");var r=await db.Reports.FindAsync(id)??throw new NotFoundException("Report missing.");var p=await db.Posts.FindAsync(r.PostId)??throw new NotFoundException("Post missing.");p.Hidden=true;r.Closed=true;db.Events.Add(new AdminEvent{ActorId=Me,Action="Hid post "+p.Id});await db.SaveChangesAsync();return NoContent();}
    [HttpPost("reviews/{id:guid}")]public async Task<IActionResult> Review(Guid id,ReviewInput r){
        var b=await db.Reservations.SingleOrDefaultAsync(x=>x.Id==id&&x.BuyerId==Me);if(b==null||b.Status!="Sandbox booked"||b.Date.AddDays(b.Nights)>DateOnly.FromDateTime(DateTime.UtcNow))throw new ForbiddenException("Reviews open after your completed sandbox stay.");
        if(await db.Reviews.AnyAsync(x=>x.ReservationId==id))throw new ConflictException("This booking already has a review.");
        db.Reviews.Add(new BookingReview{ReservationId=id,Rating=r.Rating,Text=r.Text});await db.SaveChangesAsync();return NoContent();}
    /// <summary>Average rating and latest reviews for a destination (slug) or a guide/agency (owner), from verified bookings.</summary>
    [AllowAnonymous,HttpGet("reviews/summary")]public async Task<object> ReviewSummary(string? slug,Guid? owner){
        var q=from r in db.Reviews where !r.Hidden
              join b in db.Reservations on r.ReservationId equals b.Id
              where db.Set<ReservationLine>().Any(l=>l.ReservationId==b.Id&&db.Listings.Any(x=>x.Id==l.ListingId&&(slug==null||x.Slug==slug)&&(owner==null||x.OwnerId==owner)))
              orderby b.Date descending
              select new{r.Id,r.Rating,r.Text,b.BuyerId,b.Date};
        var list=await q.Take(50).ToListAsync();
        var ids=list.Select(x=>x.BuyerId).Distinct().ToList();
        var names=await users.Users.Where(u=>ids.Contains(u.Id)).ToDictionaryAsync(u=>u.Id,u=>u.DisplayName);
        return new{count=list.Count,average=list.Count==0?0:Math.Round(list.Average(x=>x.Rating),1),
            stars=Enumerable.Range(1,5).Reverse().Select(n=>new{n,count=list.Count(x=>x.Rating==n)}),
            items=list.Take(6).Select(x=>new{x.Id,x.Rating,x.Text,author=(names.GetValueOrDefault(x.BuyerId)??"Traveler").Split(' ')[0],date=x.Date})};
    }
    [AllowAnonymous,HttpGet("reviews")]public async Task<object> Reviews()=>await db.Reviews.Where(x=>!x.Hidden).Select(x=>new{x.Id,x.Rating,x.Text}).Take(200).ToListAsync();
}
