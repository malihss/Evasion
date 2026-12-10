using Microsoft.AspNetCore.Mvc;
using Wayfarer.Application.Exceptions;

namespace Wayfarer.Api.Middleware;

public class ExceptionMiddleware(RequestDelegate next, ILogger<ExceptionMiddleware> log)
{
    public async Task InvokeAsync(HttpContext ctx)
    {
        try { await next(ctx); }
        catch (AppException ex)
        {
            await Write(ctx, ex.StatusCode, ex.Message);
        }
        catch (OperationCanceledException) when (ctx.RequestAborted.IsCancellationRequested) { }
        catch (Exception ex)
        {
            log.LogError(ex, "Unhandled exception on {Path}", ctx.Request.Path);
            await Write(ctx, 500, "Something went wrong on our side. Try again in a moment.");
        }
    }

    private static Task Write(HttpContext ctx, int status, string detail)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new ProblemDetails { Status = status, Detail = detail });
    }
}
