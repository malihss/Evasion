using Wayfarer.Application.Services;
using Xunit;
namespace Evasion.Tests;
public class SandboxPricingTests
{
    [Theory]
    [InlineData("Hotel",2,3,300)]
    [InlineData("Hotel",3,3,600)]
    [InlineData("Flight",3,3,300)]
    [InlineData("Guide",1,7,100)]
    public void QuotesRoomsPerNightAndOtherServicesPerTraveler(string kind,int travelers,int nights,int expected)
    {
        var provider=new SandboxPricing();
        Assert.Equal((decimal)expected,provider.Total(kind,100m,travelers,nights));
    }
}
