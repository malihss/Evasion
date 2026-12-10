using Microsoft.EntityFrameworkCore;
using Wayfarer.Application.Exceptions;
using Wayfarer.Application.Services;
using Wayfarer.Domain.Entities;
using Wayfarer.Infrastructure.Persistence;
using Wayfarer.Shared.Dtos;

namespace Wayfarer.Infrastructure.Services;
public class MarketService(MarketDb db,WayfarerDbContext accounts,IInventoryPricing pricing)
{
    public async Task<Partner> Require(Guid user,params string[] roles){
        var p=await db.Partners.FindAsync(user);
        if(p?.Status!="Approved"||!roles.Contains(p.Role))throw new ForbiddenException("An approved partner account is required.");
        return p;
    }
    public static readonly string[] Staff=["Admin","Agency"];
    public async Task Apply(Guid user,PartnerInput r){
        if(r.Role!="Guide")throw new BadRequestException("Évasion is run by its own agency: only guides can apply to join the team.");
        if(await db.Partners.AnyAsync(x=>x.UserId==user))throw new ConflictException("Your application is already on file.");
        db.Partners.Add(new Partner{UserId=user,Role=r.Role,Name=r.Name,Biography=r.Biography,Languages=r.Languages});
        await db.SaveChangesAsync();
    }
    public async Task Publish(Guid user,ListingInput r){
        var p=await Require(user,"Agency","Admin","Guide");
        if(p.Role=="Guide" && r.Kind is not ("Guide" or "Experience"))throw new ForbiddenException("Guides can publish guides and experiences.");
        if(r.Until<r.From||!await accounts.Destinations.AnyAsync(x=>x.Slug==r.Slug))throw new BadRequestException("Check the destination and availability dates.");
        db.Listings.Add(new Listing{OwnerId=user,Slug=r.Slug,Kind=r.Kind,Title=r.Title,Description=r.Description,Price=r.Price,Capacity=r.Capacity,From=r.From,Until=r.Until});await db.SaveChangesAsync();
    }
    private static void ValidateDates(DateOnly date,int nights){
        if(date<DateOnly.FromDateTime(DateTime.UtcNow)||date.Year>9900||nights<1||nights>60)
            throw new BadRequestException("Choose valid travel dates.");
    }
    private async Task<List<Reservation>> ActiveReservations(Listing offer,DateOnly date,int nights){
        var end=date.AddDays(offer.Kind=="Hotel"?nights-1:offer.Kind=="Flight"?nights:0);
        return await db.Reservations.Include(x=>x.Lines).Where(x=>x.Status=="Sandbox booked"&&
            x.Lines.Any(l=>l.ListingId==offer.Id)&&x.Date<=end&&x.Date>=date.AddDays(-60)).ToListAsync();
    }
    private static int Units(Reservation r,Listing o){
        var line=r.Lines.Single(l=>l.ListingId==o.Id);
        return o.Kind=="Hotel"?(line.Rooms>0?line.Rooms:(r.Travelers+1)/2):r.Travelers;
    }
    private static int Available(Listing o,DateOnly date,int nights,List<Reservation> active){
        int days=o.Kind=="Hotel"?nights:1;
        if(date<o.From||date.AddDays(o.Kind=="Flight"?nights:days-1)>o.Until)return 0;
        if(o.Kind=="Flight"){
            var outbound=active.Where(b=>b.Date==date).Sum(b=>b.Travelers);
            var inbound=active.Where(b=>b.Date.AddDays(b.Nights)==date.AddDays(nights)).Sum(b=>b.Travelers);
            return o.Capacity-Math.Max(outbound,inbound);
        }
        return Enumerable.Range(0,days).Select(i=>{
            var day=date.AddDays(i);
            return o.Capacity-active.Where(b=>b.Date<=day&&day<b.Date.AddDays(o.Kind=="Hotel"?b.Nights:1)).Sum(b=>Units(b,o));
        }).Min();
    }
    private static string[] SeatLabels(int count)=> Enumerable.Range(0,count).Select(i=>$"{i/6+1}{(char)('A'+i%6)}").ToArray();
    private static string[] FreeSeats(Listing offer,List<Reservation> active,DateOnly date,int nights,bool returning){
        var used=active.Where(r=>returning?r.Date.AddDays(r.Nights)==date.AddDays(nights):r.Date==date).SelectMany(r=>r.Lines.Where(l=>l.ListingId==offer.Id))
            .SelectMany(l=>returning?l.ReturnSeats:l.Seats).ToHashSet();
        return SeatLabels(offer.Capacity).Where(s=>!used.Contains(s)).ToArray();
    }
    public async Task<object> SeatMap(Guid id,DateOnly date,int nights){
        ValidateDates(date,nights);
        var offer=await db.Listings.FindAsync(id);
        if(offer?.Kind!="Flight")throw new NotFoundException("Flight not found.");
        var active=await ActiveReservations(offer,date,nights);
        var all=SeatLabels(offer.Capacity);var outbound=FreeSeats(offer,active,date,nights,false);var inbound=FreeSeats(offer,active,date,nights,true);
        return new{all,outbound,inbound,available=Available(offer,date,nights,active)};
    }
    public async Task<object> Suggest(JourneyInput r){
        ValidateDates(r.Date,r.Nights);
        var offers=await db.Listings.Where(x=>x.Slug==r.Slug).OrderBy(x=>x.Price).ThenBy(x=>x.Title).ToListAsync();
        var available=new List<Listing>();
        foreach(var o in offers){
            var active=await ActiveReservations(o,r.Date,r.Nights);
            if(Available(o,r.Date,r.Nights,active)>=(o.Kind=="Hotel"?(r.Travelers+1)/2:r.Travelers))available.Add(o);
        }
        var flight=available.FirstOrDefault(x=>x.Kind=="Flight");
        var hotel=available.FirstOrDefault(x=>x.Kind=="Hotel");
        if(flight==null||hotel==null)throw new ConflictException("A flight and hotel combination is unavailable for these dates.");
        var selected=new List<Listing>{flight,hotel};
        var total=selected.Sum(o=>pricing.Total(o.Kind,o.Price,r.Travelers,r.Nights));
        if(total>r.Budget)throw new ConflictException($"The lowest available flight and hotel combination costs EUR {total:0.00}. Adjust dates or budget.");
        var interests=available.Where(o=>o.Kind=="Experience").OrderByDescending(o=>
            (r.Style=="Food & culture"&&(o.Title.Contains("tasting",StringComparison.OrdinalIgnoreCase)||o.Description.Contains("Restaurant",StringComparison.OrdinalIgnoreCase)))||
            (r.Style=="Sightseeing"&&o.Description.Contains("Attraction",StringComparison.OrdinalIgnoreCase))).ThenBy(o=>o.Price);
        foreach(var o in interests.Take(Math.Min(r.Nights,3))){
            var price=pricing.Total(o.Kind,o.Price,r.Travelers,r.Nights);
            if(total+price<=r.Budget){selected.Add(o);total+=price;}
        }
        if(r.Style=="Private guide"){
            var guide=available.FirstOrDefault(o=>o.Kind=="Guide");
            if(guide!=null&&total+guide.Price*r.Travelers<=r.Budget){selected.Add(guide);total+=guide.Price*r.Travelers;}
        }
        var flights=await ActiveReservations(flight,r.Date,r.Nights);
        return new{listingIds=selected.Select(o=>o.Id).ToArray(),total,selections=new[]{
            new ReservationSelection(flight.Id,FreeSeats(flight,flights,r.Date,r.Nights,false).Take(r.Travelers).ToArray(),
                FreeSeats(flight,flights,r.Date,r.Nights,true).Take(r.Travelers).ToArray()),
            new ReservationSelection(hotel.Id,Rooms:(r.Travelers+1)/2)
        },explanation="Available sandbox flight and stay, with activities selected within your budget. Review or customize each selection before confirming."};
    }
    private static string[] AssignSeats(string[]? requested,string[] free,int travelers){
        var selected=requested is {Length:>0}?requested:free.Take(travelers).ToArray();
        if(selected.Length!=travelers||selected.Distinct().Count()!=travelers||selected.Any(s=>!free.Contains(s)))
            throw new ConflictException("Seat choice is no longer available. Select one seat per traveler for each segment.");
        return selected;
    }
    public async Task<Reservation> Checkout(Guid buyer,CheckoutInput r){
        await using var tx=await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(791015)");
        var prior=await db.Reservations.Include(x=>x.Lines).FirstOrDefaultAsync(x=>x.BuyerId==buyer&&x.RequestKey==r.RequestKey);
        if(prior!=null)return prior;
        ValidateDates(r.Date,r.Nights);
        if(r.RequestKey==Guid.Empty)throw new BadRequestException("Missing booking request key.");
        var offers=await db.Listings.Where(x=>r.ListingIds.Contains(x.Id)).ToListAsync();
        if(offers.Count!=r.ListingIds.Length||offers.Select(x=>x.Slug).Distinct().Count()!=1||
            offers.Count(x=>x.Kind=="Flight")>1||offers.Count(x=>x.Kind=="Hotel")>1)throw new BadRequestException("Choose offers at one destination with one flight and one hotel.");
        var selections=r.Selections??[];
        if(selections.Select(s=>s.ListingId).Distinct().Count()!=selections.Length||selections.Any(s=>!r.ListingIds.Contains(s.ListingId)))
            throw new BadRequestException("Invalid reservation selections.");
        var res=new Reservation{BuyerId=buyer,RequestKey=r.RequestKey,Date=r.Date,Travelers=r.Travelers,Nights=r.Nights,
            Payment=System.Text.RegularExpressions.Regex.IsMatch(r.Payment??"",@"^[\p{L}\d •·]{0,60}$")?(r.Payment??"").Trim():""};
        foreach(var o in offers){
            var selection=selections.SingleOrDefault(s=>s.ListingId==o.Id);
            var line=new ReservationLine{ListingId=o.Id,Title=o.Title,Subtotal=pricing.Total(o.Kind,o.Price,r.Travelers,r.Nights)};
            int units=r.Travelers;
            if(o.Kind=="Hotel"){
                line.Rooms=selection?.Rooms>0?selection.Rooms:(r.Travelers+1)/2;
                if(line.Rooms<(r.Travelers+1)/2||line.Rooms>r.Travelers)throw new BadRequestException("Choose enough rooms for the travelers.");
                units=line.Rooms;
                line.Subtotal=o.Price*units*r.Nights;
            }
            var active=await ActiveReservations(o,r.Date,r.Nights);
            if(units>Available(o,r.Date,r.Nights,active))throw new ConflictException("This offer has insufficient capacity or is outside its available dates.");
            if(o.Kind=="Flight"){
                line.Seats=AssignSeats(selection?.Seats,FreeSeats(o,active,r.Date,r.Nights,false),r.Travelers);
                line.ReturnSeats=AssignSeats(selection?.ReturnSeats,FreeSeats(o,active,r.Date,r.Nights,true),r.Travelers);
                line.CheckedBags=selection?.CheckedBags??0;
                if(line.CheckedBags>r.Travelers*2)throw new BadRequestException("Up to two checked bags per traveler.");
                line.Subtotal+=line.CheckedBags*35m;
            }
            res.Lines.Add(line);
        }
        res.Total=res.Lines.Sum(x=>x.Subtotal);
        if(res.Total!=r.ExpectedTotal)throw new ConflictException("The price has changed. Review your selection again.");
        db.Reservations.Add(res);await db.SaveChangesAsync();await tx.CommitAsync();return res;
    }
}
