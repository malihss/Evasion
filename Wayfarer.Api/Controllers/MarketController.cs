using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Wayfarer.Application.Exceptions;
using Wayfarer.Domain.Entities;
using Wayfarer.Infrastructure.Persistence;
using Wayfarer.Infrastructure.Services;
using Wayfarer.Shared.Dtos;
namespace Wayfarer.Api.Controllers;
[ApiController,Authorize,Route("api/market")]
public class MarketController(MarketDb db,MarketService service):ControllerBase
{
    private Guid Me=>User.GetUserId();
    [HttpGet("account")] public async Task<object> Account(){var p=await db.Partners.FindAsync(Me);return new{role=p?.Role??"Client",status=p?.Status??"Active",profile=p};}
    [AllowAnonymous,HttpGet("listings")] public async Task<object> Listings(string? slug,string? kind,Guid? owner)=>
        await db.Listings.Where(x=>(slug==null||x.Slug==slug)&&(kind==null||x.Kind==kind)&&(owner==null||x.OwnerId==owner)).OrderBy(x=>x.Title).Take(250).ToListAsync();
    [AllowAnonymous,HttpGet("partners")] public async Task<object> Partners()=>await db.Partners.Where(x=>x.Status=="Approved"&&x.Role!="Admin").ToListAsync();
    [HttpPost("apply")] public async Task<IActionResult> Apply(PartnerInput r){await service.Apply(Me,r);return NoContent();}
    [HttpPost("listings")]public async Task<IActionResult> Publish(ListingInput r){await service.Publish(Me,r);return NoContent();}
    [AllowAnonymous,HttpGet("seats/{id:guid}")]public Task<object> Seats(Guid id,DateOnly date,int nights=1)=>service.SeatMap(id,date,nights);
    [AllowAnonymous,HttpPost("suggest")]public Task<object> Suggest(JourneyInput input)=>service.Suggest(input);
    [HttpPost("journey-requests")]public async Task<IActionResult> RequestJourney(JourneyRequestInput input){
        var partner=await db.Partners.FindAsync(input.PartnerId);
        if(partner==null||partner.Status!="Approved"||partner.Role is not ("Agency" or "Guide")||partner.UserId==Me)
            throw new BadRequestException("Choose an approved guide or agency.");
        if(input.Date<DateOnly.FromDateTime(DateTime.UtcNow))throw new BadRequestException("Choose a future travel date.");
        // A curated destination (slug) or any place in the world ("City, Country").
        if(string.IsNullOrWhiteSpace(input.Slug)||input.Slug.Length>120)throw new BadRequestException("Choose a valid destination.");
        db.JourneyRequests.Add(new JourneyRequest{BuyerId=Me,PartnerId=partner.UserId,Destination=input.Slug,Date=input.Date,
            Nights=input.Nights,Travelers=input.Travelers,Budget=input.Budget,Preferences=input.Preferences});
        await db.SaveChangesAsync();return NoContent();
    }
    [HttpGet("journey-requests")]public async Task<object> JourneyRequests([FromServices]WayfarerDbContext users){
        var staff=await IsStaff();
        var requests=await db.JourneyRequests.Where(x=>staff||x.BuyerId==Me||x.PartnerId==Me).OrderByDescending(x=>x.Created).ToListAsync();
        var ids=requests.Select(r=>r.BuyerId).Distinct().ToArray();
        var clients=await users.Users.Where(u=>ids.Contains(u.Id)).ToDictionaryAsync(u=>u.Id,u=>u.DisplayName);
        var partners=await db.Partners.ToDictionaryAsync(p=>p.UserId,p=>p.Name);
        return requests.Select(r=>new{r.Id,r.Destination,r.Date,r.Nights,r.Travelers,r.Budget,r.Preferences,r.Response,r.ProposalListingIds,r.Created,
            client=clients.GetValueOrDefault(r.BuyerId,"Traveler"),partner=partners.GetValueOrDefault(r.PartnerId,"Partner"),received=r.PartnerId==Me||(staff&&r.BuyerId!=Me)});
    }
    [HttpPut("journey-requests/{id:guid}")]public async Task<IActionResult> Respond(Guid id,JourneyProposalInput input,[FromServices] Wayfarer.Api.Mail.EmailService mail, [FromServices] Wayfarer.Application.Abstractions.IUserRepository users){
        var responder=await service.Require(Me,"Agency","Admin","Guide");var staff=MarketService.Staff.Contains(responder.Role);
        var request=await db.JourneyRequests.FirstOrDefaultAsync(x=>x.Id==id&&(staff||x.PartnerId==Me))??throw new NotFoundException("Request not found.");
        var offers=await db.Listings.Where(x=>input.ListingIds.Contains(x.Id)&&x.Slug==request.Destination).ToListAsync();
        if(offers.Count!=input.ListingIds.Length||offers.Count(x=>x.Kind=="Flight")>1||offers.Count(x=>x.Kind=="Hotel")>1||
           offers.Any(o=>request.Date<o.From||request.Date.AddDays(o.Kind=="Hotel"?request.Nights-1:o.Kind=="Flight"?request.Nights:0)>o.Until))
            throw new BadRequestException("Choose valid offers for the requested destination and dates.");
        request.Response=input.Text;request.ProposalListingIds=input.ListingIds;await db.SaveChangesAsync();
        if(await users.GetByIdAsync(request.BuyerId) is {} u)
            await mail.Send(u.Email,"Votre proposition de voyage est prête","Votre proposition est arrivée",
                $"<p>Bonjour {Wayfarer.Api.Mail.EmailService.Html(u.DisplayName)},</p><p>Un spécialiste Évasion a répondu à votre demande de voyage du {request.Date:dd/MM/yyyy} ({request.Nights} nuit(s), {request.Travelers} voyageur(s)).</p><blockquote style=\"border-left:3px solid #c7a56a;margin:0;padding:.4rem 1rem;color:#555\">{Wayfarer.Api.Mail.EmailService.Html(input.Text)}</blockquote>",
                "Voir la proposition",$"{Request.Scheme}://{Request.Host}/requests");
        return NoContent();
    }
    [HttpPost("checkout")]public async Task<Reservation> Checkout(CheckoutInput r,[FromServices] Wayfarer.Api.Mail.EmailService mail, [FromServices] Wayfarer.Application.Abstractions.IUserRepository users){
        var res=await service.Checkout(Me,r);
        if(await users.GetByIdAsync(Me) is {} u)
            await mail.Send(u.Email,"Votre voyage Évasion est réservé","Votre voyage est réservé",
                $"<p>Bonjour {Wayfarer.Api.Mail.EmailService.Html(u.DisplayName)},</p><p>Départ le {res.Date:dd/MM/yyyy} · {res.Nights} nuit(s) · {res.Travelers} voyageur(s)<br>Total : {res.Total:0.00} EUR<br>Référence : <b>{res.Id.ToString()[..8].ToUpperInvariant()}</b></p><p>Réservation de démonstration : rien n’est débité.</p>",
                "Voir mes réservations",$"{Request.Scheme}://{Request.Host}/bookings");
        return res;
    }
    [HttpGet("bookings")]public async Task<object> Bookings()=>await db.Reservations.Include(x=>x.Lines).Where(x=>x.BuyerId==Me).OrderByDescending(x=>x.Created).ToListAsync();
    [HttpPost("bookings/{id:guid}/cancel")]public async Task<IActionResult> Cancel(Guid id){
        if(await db.Reservations.Where(x=>x.Id==id&&x.BuyerId==Me&&x.Status=="Sandbox booked"&&x.Date>=DateOnly.FromDateTime(DateTime.UtcNow)).ExecuteUpdateAsync(p=>p.SetProperty(x=>x.Status,"Sandbox cancelled"))==0)throw new ConflictException("This reservation cannot be cancelled.");
        return NoContent();
    }
    [HttpGet("desk")]public async Task<object> Desk(){
        var p=await service.Require(Me,"Guide","Agency","Admin");
        var offers=db.Listings.Where(x=>MarketService.Staff.Contains(p.Role)||x.OwnerId==Me);
        var rows=await db.Set<ReservationLine>().Where(x=>offers.Select(o=>o.Id).Contains(x.ListingId)).Join(db.Reservations,l=>l.ReservationId,r=>r.Id,(l,r)=>new{r.Id,r.Date,r.Status,l.Title,l.Subtotal,r.Travelers}).OrderByDescending(x=>x.Date).Take(500).ToListAsync();
        return new{profile=p,offers=await offers.OrderBy(x=>x.Title).ToListAsync(),rows,revenue=rows.Where(x=>x.Status=="Sandbox booked").Sum(x=>x.Subtotal)};
    }
    [HttpGet("admin")]public async Task<object> Admin([FromServices]WayfarerDbContext users){
        await service.Require(Me,MarketService.Staff);
        return new{userList=await users.Users.OrderBy(x=>x.DisplayName).Select(x=>new{x.Id,x.DisplayName,x.Email}).Take(500).ToListAsync(),users=await users.Users.CountAsync(),bookings=await db.Reservations.CountAsync(),reviews=await db.Reviews.CountAsync(),partners=await db.Partners.OrderBy(x=>x.Name).ToListAsync(),reports=await db.Reports.Where(x=>!x.Closed).ToListAsync(),events=await db.Events.OrderByDescending(x=>x.At).Take(30).ToListAsync()};
    }
    [HttpPost("admin/reject/{id:guid}")]public async Task<IActionResult> Reject(Guid id){
        await service.Require(Me,MarketService.Staff);var p=await db.Partners.FindAsync(id)??throw new NotFoundException("Application missing.");
        if(p.Status!="Pending")throw new ConflictException("Only pending applications can be rejected.");
        db.Partners.Remove(p);db.Events.Add(new AdminEvent{ActorId=Me,Action="Rejected partner application "+id});await db.SaveChangesAsync();return NoContent();
    }
    [HttpDelete("admin/users/{id:guid}")]public async Task<IActionResult> DeleteUser(Guid id,[FromServices]WayfarerDbContext users){
        await service.Require(Me,MarketService.Staff);
        if(id==Me)throw new BadRequestException("You cannot delete your own account.");
        var user=await users.Users.FindAsync(id)??throw new NotFoundException("User not found.");
        var partner=await db.Partners.FindAsync(id);
        if(partner!=null&&MarketService.Staff.Contains(partner.Role))throw new ForbiddenException("Agency staff accounts cannot be deleted here.");
        if(await db.Reservations.AnyAsync(x=>x.BuyerId==id)||await db.FlightOrders.AnyAsync(x=>x.BuyerId==id))
            throw new ConflictException("This user has bookings on record. Keep the account for traceability.");
        if(await db.Listings.AnyAsync(x=>x.OwnerId==id))throw new ConflictException("This partner still has published offers.");
        await db.JourneyRequests.Where(x=>x.BuyerId==id||x.PartnerId==id).ExecuteDeleteAsync();
        if(partner!=null)db.Partners.Remove(partner);
        db.Events.Add(new AdminEvent{ActorId=Me,Action="Deleted user "+user.Email});
        await db.SaveChangesAsync();
        try{users.Users.Remove(user);await users.SaveChangesAsync();}
        catch(DbUpdateException){throw new ConflictException("This user still has community content or trips shared with others and cannot be deleted.");}
        return NoContent();
    }
    private async Task<bool> IsStaff(){var p=await db.Partners.FindAsync(Me);return p?.Status=="Approved"&&MarketService.Staff.Contains(p.Role);}

    // ---------- Agency back-office ----------
    [HttpGet("agency/reservations")]public async Task<object> AgencyReservations([FromServices]WayfarerDbContext users){
        await service.Require(Me,MarketService.Staff);
        var list=await db.Reservations.Include(x=>x.Lines).OrderByDescending(x=>x.Created).Take(500).ToListAsync();
        var ids=list.Select(x=>x.BuyerId).Distinct().ToArray();
        var clients=await users.Users.Where(u=>ids.Contains(u.Id)).ToDictionaryAsync(u=>u.Id,u=>new{u.DisplayName,u.Email});
        var guides=await db.Partners.Where(x=>x.Role=="Guide").ToDictionaryAsync(x=>x.UserId,x=>x.Name);
        return list.Select(r=>new{r.Id,r.Date,r.Nights,r.Travelers,r.Status,r.Total,r.Payment,r.Created,r.GuideId,
            guide=r.GuideId is {} g?guides.GetValueOrDefault(g):null,
            client=clients.TryGetValue(r.BuyerId,out var c)?c.DisplayName:"Traveler",email=c?.Email??"",
            lines=r.Lines.Select(l=>new{l.Title,l.Subtotal,l.Rooms,l.Seats,l.ReturnSeats})});
    }
    [HttpPut("agency/reservations/{id:guid}/guide")]public async Task<IActionResult> AssignGuide(Guid id,AssignInput input){
        await service.Require(Me,MarketService.Staff);
        var r=await db.Reservations.FindAsync(id)??throw new NotFoundException("Booking not found.");
        if(input.GuideId is {} g&&!await db.Partners.AnyAsync(x=>x.UserId==g&&x.Role=="Guide"&&x.Status=="Approved"))throw new BadRequestException("Choose an approved guide of the team.");
        r.GuideId=input.GuideId;db.Events.Add(new AdminEvent{ActorId=Me,Action=(input.GuideId==null?"Unassigned guide from ":"Assigned guide to ")+"booking "+id});
        await db.SaveChangesAsync();return NoContent();
    }
    [HttpPost("agency/reservations/{id:guid}/cancel")]public async Task<IActionResult> AgencyCancel(Guid id){
        await service.Require(Me,MarketService.Staff);
        if(await db.Reservations.Where(x=>x.Id==id&&x.Status=="Sandbox booked").ExecuteUpdateAsync(p=>p.SetProperty(x=>x.Status,"Sandbox cancelled"))==0)throw new ConflictException("This booking is already cancelled.");
        db.Events.Add(new AdminEvent{ActorId=Me,Action="Cancelled booking "+id});await db.SaveChangesAsync();return NoContent();
    }
    [HttpGet("agency/clients")]public async Task<object> AgencyClients([FromServices]WayfarerDbContext users){
        await service.Require(Me,MarketService.Staff);
        var pros=await db.Partners.Select(x=>x.UserId).ToListAsync();
        var stats=await db.Reservations.GroupBy(x=>x.BuyerId).Select(g=>new{Id=g.Key,Bookings=g.Count(),Spent=g.Where(x=>x.Status=="Sandbox booked").Sum(x=>x.Total),Last=g.Max(x=>x.Created)}).ToDictionaryAsync(x=>x.Id);
        var people=await users.Users.Where(u=>!pros.Contains(u.Id)).OrderBy(u=>u.DisplayName).Select(u=>new{u.Id,u.DisplayName,u.Email}).Take(1000).ToListAsync();
        return people.Select(u=>{stats.TryGetValue(u.Id,out var s);return new{u.Id,u.DisplayName,u.Email,bookings=s?.Bookings??0,spent=s?.Spent??0,last=s?.Last};});
    }
    [HttpPut("listings/{id:guid}")]public async Task<IActionResult> UpdateListing(Guid id,ListingInput r){
        var p=await service.Require(Me,"Agency","Admin","Guide");
        var l=await db.Listings.FindAsync(id)??throw new NotFoundException("Offer not found.");
        if(!MarketService.Staff.Contains(p.Role)&&l.OwnerId!=Me)throw new ForbiddenException("You can only edit your own offers.");
        if(r.Until<r.From)throw new BadRequestException("The end of availability must be after its start.");
        l.Title=r.Title;l.Description=r.Description;l.Price=r.Price;l.Capacity=r.Capacity;l.From=r.From;l.Until=r.Until;
        await db.SaveChangesAsync();return NoContent();
    }
    [HttpDelete("listings/{id:guid}")]public async Task<IActionResult> DeleteListing(Guid id){
        var p=await service.Require(Me,"Agency","Admin","Guide");
        var l=await db.Listings.FindAsync(id)??throw new NotFoundException("Offer not found.");
        if(!MarketService.Staff.Contains(p.Role)&&l.OwnerId!=Me)throw new ForbiddenException("You can only remove your own offers.");
        if(await db.Set<ReservationLine>().AnyAsync(x=>x.ListingId==id))throw new ConflictException("This offer has bookings: change its availability dates instead of deleting it.");
        db.Listings.Remove(l);await db.SaveChangesAsync();return NoContent();
    }

    // ---------- Guide ----------
    [HttpGet("guide/missions")]public async Task<object> Missions([FromServices]WayfarerDbContext users){
        await service.Require(Me,"Guide");
        var list=await db.Reservations.Include(x=>x.Lines).Where(x=>x.GuideId==Me).OrderBy(x=>x.Date).ToListAsync();
        var ids=list.Select(x=>x.BuyerId).Distinct().ToArray();
        var clients=await users.Users.Where(u=>ids.Contains(u.Id)).ToDictionaryAsync(u=>u.Id,u=>u.DisplayName);
        return list.Select(r=>new{r.Id,r.Date,r.Nights,r.Travelers,r.Status,client=clients.GetValueOrDefault(r.BuyerId,"Traveler"),lines=r.Lines.Select(l=>l.Title)});
    }

    [HttpPost("admin/verify/{id:guid}")]public async Task<IActionResult> Verify(Guid id){
        await service.Require(Me,MarketService.Staff);var p=await db.Partners.FindAsync(id)??throw new NotFoundException("Application missing.");
        p.Status="Approved";db.Events.Add(new AdminEvent{ActorId=Me,Action="Approved partner "+id});await db.SaveChangesAsync();return NoContent();
    }
}
