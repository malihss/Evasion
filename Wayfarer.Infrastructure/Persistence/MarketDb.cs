using Microsoft.EntityFrameworkCore;
using Wayfarer.Domain.Entities;
using Wayfarer.Application.Abstractions;
using Microsoft.Extensions.Configuration;

namespace Wayfarer.Infrastructure.Persistence;
public class MarketDb(DbContextOptions<MarketDb> options):DbContext(options)
{
    public DbSet<Partner> Partners=>Set<Partner>();
    public DbSet<Listing> Listings=>Set<Listing>();
    public DbSet<Reservation> Reservations=>Set<Reservation>();
    public DbSet<TravelPost> Posts=>Set<TravelPost>();
    public DbSet<JoinApplication> Applications=>Set<JoinApplication>();
    public DbSet<TravelMessage> Messages=>Set<TravelMessage>();
    public DbSet<BookingReview> Reviews=>Set<BookingReview>();
    public DbSet<ModerationReport> Reports=>Set<ModerationReport>();
    public DbSet<TravelerBlock> Blocks=>Set<TravelerBlock>();
    public DbSet<AdminEvent> Events=>Set<AdminEvent>();
    public DbSet<JourneyRequest> JourneyRequests=>Set<JourneyRequest>();
    public DbSet<FlightOrder> FlightOrders=>Set<FlightOrder>();
    public DbSet<HotelOrder> HotelOrders=>Set<HotelOrder>();
    protected override void OnModelCreating(ModelBuilder b){
        b.HasDefaultSchema("evasion");
        b.Entity<Partner>().HasKey(x=>x.UserId);
        b.Entity<Reservation>().HasIndex(x=>new{x.BuyerId,x.RequestKey}).IsUnique();
        b.Entity<Reservation>().HasMany(x=>x.Lines).WithOne().HasForeignKey(x=>x.ReservationId);
        b.Entity<ReservationLine>().HasOne<Listing>().WithMany().HasForeignKey(x=>x.ListingId);
        b.Entity<JoinApplication>().HasIndex(x=>new{x.PostId,x.TravelerId}).IsUnique();
        b.Entity<JoinApplication>().HasOne<TravelPost>().WithMany().HasForeignKey(x=>x.PostId);
        b.Entity<TravelMessage>().HasOne<JoinApplication>().WithMany().HasForeignKey(x=>x.ApplicationId);
        b.Entity<BookingReview>().HasIndex(x=>x.ReservationId).IsUnique();
        b.Entity<BookingReview>().HasOne<Reservation>().WithMany().HasForeignKey(x=>x.ReservationId);
        b.Entity<TravelerBlock>().HasKey(x=>new{x.UserId,x.BlockedId});
        b.Entity<FlightOrder>().HasIndex(x=>x.BuyerId);
        b.Entity<HotelOrder>().HasIndex(x=>x.BuyerId);
    }
    public async Task Initialize(WayfarerDbContext baseDb,IConfiguration config,IPasswordService passwords){
        await using var tx=await Database.BeginTransactionAsync();
        await Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(791014)");
        if(!await Database.SqlQueryRaw<bool>("SELECT to_regclass('evasion.\"Listings\"') IS NOT NULL AS \"Value\"").SingleAsync())
            await Database.ExecuteSqlRawAsync(Database.GenerateCreateScript());
        // Additive upgrade for installations created by an earlier Évasion release.
        await Database.ExecuteSqlRawAsync("""
            ALTER TABLE evasion."ReservationLine" ADD COLUMN IF NOT EXISTS "Seats" text[] NOT NULL DEFAULT ARRAY[]::text[];
            ALTER TABLE evasion."ReservationLine" ADD COLUMN IF NOT EXISTS "ReturnSeats" text[] NOT NULL DEFAULT ARRAY[]::text[];
            ALTER TABLE evasion."ReservationLine" ADD COLUMN IF NOT EXISTS "CheckedBags" integer NOT NULL DEFAULT 0;
            ALTER TABLE evasion."ReservationLine" ADD COLUMN IF NOT EXISTS "Rooms" integer NOT NULL DEFAULT 0;
            CREATE TABLE IF NOT EXISTS evasion."JourneyRequests" (
                "Id" uuid PRIMARY KEY,"BuyerId" uuid NOT NULL,"PartnerId" uuid NOT NULL,
                "Destination" text NOT NULL,"Date" date NOT NULL,"Nights" integer NOT NULL,
                "Travelers" integer NOT NULL,"Budget" numeric NOT NULL,"Preferences" text NOT NULL,
                "Response" text NOT NULL,"Created" timestamptz NOT NULL
            );
            ALTER TABLE evasion."JourneyRequests" ADD COLUMN IF NOT EXISTS "ProposalListingIds" uuid[] NOT NULL DEFAULT ARRAY[]::uuid[];
            ALTER TABLE evasion."Reservations" ADD COLUMN IF NOT EXISTS "Payment" text NOT NULL DEFAULT '';
            ALTER TABLE evasion."Posts" ADD COLUMN IF NOT EXISTS "Place" text NOT NULL DEFAULT '';
            ALTER TABLE evasion."Posts" ADD COLUMN IF NOT EXISTS "Country" text NOT NULL DEFAULT '';
            ALTER TABLE evasion."Posts" ADD COLUMN IF NOT EXISTS "Image" text NULL;
            ALTER TABLE evasion."Posts" ADD COLUMN IF NOT EXISTS "Lat" double precision NULL;
            ALTER TABLE evasion."Posts" ADD COLUMN IF NOT EXISTS "Lon" double precision NULL;
            UPDATE evasion."Posts" p SET "Place"=d."Name","Country"=d."Country" FROM public."Destinations" d WHERE p."Slug"=d."Slug" AND p."Place"='';
            CREATE TABLE IF NOT EXISTS evasion."SavedPlaces" (
                "UserId" uuid NOT NULL,"Name" text NOT NULL,"Country" text NOT NULL,"Kind" text NOT NULL,
                "Lat" double precision NOT NULL,"Lon" double precision NOT NULL,"Image" text NULL,"Created" timestamptz NOT NULL DEFAULT now(),
                PRIMARY KEY ("UserId","Name","Country")
            );
            ALTER TABLE evasion."Reservations" ADD COLUMN IF NOT EXISTS "GuideId" uuid NULL;
            UPDATE evasion."Partners" SET "Name"='Évasion Voyages',"Biography"='The Évasion travel agency: tailor-made journeys, curated packages and local guides.' WHERE "Name"='Évasion Agency';
            UPDATE evasion."Partners" SET "Name"='Évasion Voyages · Management' WHERE "Name"='Évasion Admin';
            CREATE TABLE IF NOT EXISTS evasion."FlightOrders" (
                "Id" uuid PRIMARY KEY,"BuyerId" uuid NOT NULL,"ProviderOrderId" text NOT NULL,"BookingReference" text NOT NULL,
                "Airline" text NOT NULL,"Route" text NOT NULL,"DepartureAt" text NOT NULL,"ReturnAt" text NOT NULL,
                "Passengers" integer NOT NULL,"Total" numeric NOT NULL,"Currency" text NOT NULL,"Status" text NOT NULL,
                "RefundAmount" numeric NULL,"LiveMode" boolean NOT NULL,"Created" timestamptz NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_FlightOrders_BuyerId" ON evasion."FlightOrders" ("BuyerId");
            CREATE TABLE IF NOT EXISTS evasion."HotelOrders" (
                "Id" uuid PRIMARY KEY,"BuyerId" uuid NOT NULL,"Reference" text NOT NULL,"HotelId" text NOT NULL,"HotelName" text NOT NULL,
                "Address" text NOT NULL,"Latitude" double precision NOT NULL,"Longitude" double precision NOT NULL,"Room" text NOT NULL,"Board" text NOT NULL,
                "Refundable" boolean NOT NULL,"CheckIn" date NOT NULL,"CheckOut" date NOT NULL,"Adults" integer NOT NULL,"Rooms" integer NOT NULL,
                "GuestName" text NOT NULL,"Total" numeric NOT NULL,"Currency" text NOT NULL,"Payment" text NOT NULL,"Status" text NOT NULL,
                "Demo" boolean NOT NULL,"Created" timestamptz NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_HotelOrders_BuyerId" ON evasion."HotelOrders" ("BuyerId");
            """);
        if(!await Listings.AnyAsync()){
            foreach(var dest in await baseDb.Destinations.ToListAsync())
                foreach(var (kind,name,price) in new[]{("Flight","Economy return fare",240),("Hotel","Boutique double room",140),("Experience","Market tasting walk",45),("Guide","Private local guide",95),("Package","Three-day discovery package",490)})
                    Listings.Add(new Listing{Slug=dest.Slug,Kind=kind,Title=dest.Name+" · "+name,Price=price,Description=kind=="Flight"?"Sandbox round trip from Casablanca. One cabin bag included.":kind=="Hotel"?"Sandbox room for up to two guests. Price per room per night.":"Sandbox service priced per traveler.",Capacity=24,From=DateOnly.FromDateTime(DateTime.UtcNow),Until=DateOnly.FromDateTime(DateTime.UtcNow.AddYears(2))});
        }
        // Add alternatives and destination-specific experiences once, including on an existing database.
        if(!await Listings.AnyAsync(x=>x.Title.EndsWith("· Panorama suite"))){
            foreach(var dest in await baseDb.Destinations.Include(x=>x.Places).ToListAsync()){
                var options=new List<(string Kind,string Name,string Description,decimal Price,int Capacity)>{
                    ("Flight","Economy flexible","Sample round trip from Casablanca · 09:30 outbound / 16:45 return · 1 cabin bag · flexible sandbox fare",320,24),
                    ("Flight","Business return","Sample round trip from Casablanca · 12:00 outbound / 18:00 return · premium cabin · 1 cabin bag",780,12),
                    ("Hotel","Classic city room","Double room · two guests · breakfast included",95,20),
                    ("Hotel","Panorama suite","Double suite · two guests · breakfast and private terrace",245,10)
                };
                options.AddRange(dest.Places.Select(p=>("Experience",p.Name,p.Type+" · "+p.Description,Math.Max(10m,p.EstimatedCost),18)));
                foreach(var o in options) Listings.Add(new Listing{
                    Slug=dest.Slug,Kind=o.Kind,Title=dest.Name+" · "+o.Name,Description=o.Description,Price=o.Price,Capacity=o.Capacity,
                    From=DateOnly.FromDateTime(DateTime.UtcNow),Until=DateOnly.FromDateTime(DateTime.UtcNow.AddYears(2))
                });
            }
        }
        var pass=config["Demo:Password"];
        if(!string.IsNullOrEmpty(pass)&&pass.Length>=12){
            foreach(var role in new[]{"Admin","Agency","Guide"}){
                var email=role.ToLowerInvariant()+"@evasion.example";
                if(await baseDb.Users.AnyAsync(x=>x.Email==email))continue;
                var u=new User{Email=email,DisplayName="Évasion "+role};u.Preference=new TravelPreference{UserId=u.Id};u.PasswordHash=passwords.Hash(u,pass);
                baseDb.Users.Add(u);await baseDb.SaveChangesAsync();
                Partners.Add(new Partner{UserId=u.Id,Name=role=="Agency"?"Évasion Voyages":role=="Admin"?"Évasion Voyages · Management":u.DisplayName,Role=role,Status="Approved",Languages="French, English"});
            }
        }
        await SaveChangesAsync();await tx.CommitAsync();
    }
}
