namespace Wayfarer.Application.Services;
public interface IInventoryPricing { decimal Total(string kind,decimal price,int travelers,int nights); }
public sealed class SandboxPricing:IInventoryPricing
{
    public decimal Total(string kind,decimal price,int travelers,int nights) =>
        kind=="Hotel" ? price * ((travelers+1)/2) * nights : price*travelers;
}
