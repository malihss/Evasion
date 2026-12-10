namespace Wayfarer.Application.Exceptions;

public abstract class AppException : Exception
{
    public int StatusCode { get; }
    protected AppException(string message, int statusCode) : base(message) => StatusCode = statusCode;
}
public class NotFoundException(string message) : AppException(message, 404);
public class ConflictException(string message) : AppException(message, 409);
public class BadRequestException(string message) : AppException(message, 400);
public class ForbiddenException(string message) : AppException(message, 403);
public class UnauthorizedAppException(string message) : AppException(message, 401);
public class ServiceUnavailableException(string message) : AppException(message, 503);
