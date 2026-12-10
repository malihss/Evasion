using System.Text;
using Microsoft.EntityFrameworkCore;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using Wayfarer.Api.Middleware;
using Wayfarer.Application;
using Wayfarer.Infrastructure;
using Wayfarer.Infrastructure.Persistence;
using Wayfarer.Infrastructure.Security;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<MarketDb>(o=>o.UseNpgsql(builder.Configuration.GetConnectionString("Default")));
builder.Services.AddScoped<Wayfarer.Infrastructure.Services.MarketService>();
builder.Services.AddSingleton<Wayfarer.Application.Services.IInventoryPricing,Wayfarer.Application.Services.SandboxPricing>();
builder.Services.AddScoped<RefreshSessions>();
builder.Services.AddSingleton<Wayfarer.Api.Mail.EmailService>();
builder.Services.AddMemoryCache();
builder.Services.AddHttpClient("world", c => { c.Timeout = TimeSpan.FromSeconds(12); c.DefaultRequestHeaders.UserAgent.ParseAdd(Wayfarer.Api.Travel.WorldService.UserAgent); c.DefaultRequestHeaders.Accept.ParseAdd("application/json"); })
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AutomaticDecompression = System.Net.DecompressionMethods.All });
builder.Services.AddHttpClient("overpass", c => { c.Timeout = TimeSpan.FromSeconds(12); c.DefaultRequestHeaders.UserAgent.ParseAdd(Wayfarer.Api.Travel.WorldService.UserAgent); })
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AutomaticDecompression = System.Net.DecompressionMethods.All });
builder.Services.AddHttpClient("liteapi", c => { c.BaseAddress = new Uri("https://api.liteapi.travel/v3.0/"); c.Timeout = TimeSpan.FromSeconds(30); c.DefaultRequestHeaders.Accept.ParseAdd("application/json"); })
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AutomaticDecompression = System.Net.DecompressionMethods.All });
builder.Services.AddHttpClient("duffel", c => { c.BaseAddress = new Uri("https://api.duffel.com/"); c.Timeout = TimeSpan.FromSeconds(45);
        c.DefaultRequestHeaders.Add("Duffel-Version", "v2"); c.DefaultRequestHeaders.Accept.ParseAdd("application/json"); })
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AutomaticDecompression = System.Net.DecompressionMethods.All });
builder.Services.AddScoped<Wayfarer.Api.Travel.WorldService>();
builder.Services.AddSingleton<Wayfarer.Api.Travel.AtlasService>();
builder.Services.AddScoped<Wayfarer.Api.Travel.PoiService>();
builder.Services.AddScoped<Wayfarer.Api.Travel.HotelService>();
builder.Services.AddScoped<Wayfarer.Api.Travel.FlightService>();
builder.Services.AddRateLimiter(limits => {
    limits.RejectionStatusCode=429;
    limits.AddPolicy("auth",context=>RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "local", _=> new FixedWindowRateLimiterOptions {
            PermitLimit=100, Window=TimeSpan.FromMinutes(5), QueueLimit=0 }));
});
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

var jwt = builder.Configuration.GetSection(JwtOptions.Section).Get<JwtOptions>()
          ?? throw new InvalidOperationException("Missing Jwt configuration.");
if (string.IsNullOrWhiteSpace(jwt.Key) || jwt.Key.Length < 32)
    throw new InvalidOperationException("Jwt:Key must be at least 32 characters. Set it with dotnet user-secrets.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false; // keep "sub" as "sub"
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true, ValidIssuer = jwt.Issuer,
            ValidateAudience = true, ValidAudience = jwt.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Key)),
            ValidateLifetime = true, ClockSkew = TimeSpan.FromMinutes(1),
            NameClaimType = "name"
        };
    });
builder.Services.AddAuthorization();

var origins = builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

app.UseMiddleware<ExceptionMiddleware>();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
app.UseCors();
app.UseDefaultFiles();
// index.html must always be revalidated so browsers pick up a new release; hashed bundles can be cached for a year.
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        var name = ctx.File.Name;
        ctx.Context.Response.Headers.CacheControl =
            name.EndsWith(".html") ? "no-cache" :
            System.Text.RegularExpressions.Regex.IsMatch(name, @"-[A-Z0-9]{8,}\.(js|css)$") ? "public, max-age=31536000, immutable" : "no-cache";
    }
});
app.UseRouting();
app.UseRateLimiter();
var uploads = Path.Combine(app.Environment.ContentRootPath, "uploads");
Directory.CreateDirectory(uploads);
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(uploads),
    RequestPath = "/uploads"
});
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapFallbackToFile("index.html", new StaticFileOptions { OnPrepareResponse = ctx => ctx.Context.Response.Headers.CacheControl = "no-cache" });

using (var scope = app.Services.CreateScope())
{
    try {
        var db=scope.ServiceProvider.GetRequiredService<WayfarerDbContext>();
        await SeedData.InitializeAsync(db);
        await scope.ServiceProvider.GetRequiredService<MarketDb>().Initialize(db,builder.Configuration,scope.ServiceProvider.GetRequiredService<Wayfarer.Application.Abstractions.IPasswordService>());
        await db.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS ev_sessions (
                digest text PRIMARY KEY,user_id uuid NOT NULL REFERENCES "Users" ("Id") ON DELETE CASCADE,
                expires_at timestamptz NOT NULL);
            DELETE FROM ev_sessions WHERE expires_at<=now();
            """);
    }
    catch (Exception ex)
    {
        app.Logger.LogCritical(ex,
            "Could not prepare the database. Check that PostgreSQL is running and that ConnectionStrings:Default (host, port, database, username, password) is correct.");
        throw;
    }
}

app.Run();
