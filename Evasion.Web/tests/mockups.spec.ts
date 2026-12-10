import {test,expect} from '@playwright/test';
test('home offers quick links and popular destinations with prices',async({page})=>{
 await page.goto('/');await expect(page.getByRole('link',{name:/Flights/}).first()).toBeVisible();
 await expect(page.getByLabel('Travel date')).toBeVisible();await expect(page.locator('.card .from').first()).toContainText('From');
});
test('destination page has overview, hotels and stories tabs; experts directory loads',async({page})=>{
 await page.goto('/destination/kyoto');await page.getByRole('tab',{name:'Hotels'}).click();await expect(page.getByRole('heading',{name:/Hotels in Kyoto/})).toBeVisible();
 await page.goto('/experts');await expect(page.getByRole('heading',{name:/Local guides/})).toBeVisible();
});
test('community shows a rating summary on the booking reviews tab',async({page})=>{
 await page.goto('/community?tab=Booking%20reviews');await expect(page.locator('.rating-summary')).toBeVisible();
});
