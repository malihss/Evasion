using Microsoft.Extensions.DependencyInjection;
using Wayfarer.Application.Abstractions;
using Wayfarer.Application.Services;

namespace Wayfarer.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IDestinationService, DestinationService>();
        services.AddScoped<ITripService, TripService>();
        services.AddScoped<ICollaborationService, CollaborationService>();
        services.AddScoped<IBudgetService, BudgetService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IProfileService, ProfileService>();
        services.AddScoped<IExportService, ExportService>();
        return services;
    }
}
