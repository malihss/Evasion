import {test,expect} from '@playwright/test';
test('create itinerary, edit activity, add budget and reload',async({page})=>{
 await page.goto('/register');await page.getByLabel('Your name').fill('Garden Guest');await page.getByLabel('Email',{exact:true}).fill('garden-'+Date.now()+'@example.org');await page.getByLabel('Password',{exact:true}).fill('Example1234');await page.getByRole('button',{name:'Create account'}).click();
 await page.getByRole('link',{name:'Plan a trip'}).click();await page.getByLabel('Trip name').fill('Rif weekend');await page.getByRole('combobox',{name:'Destination',exact:true}).selectOption({label:'Chefchaouen, Morocco'});await page.getByLabel('Arrival').fill('2027-04-10');await page.getByLabel('Departure').fill('2027-04-11');await page.getByRole('button',{name:'Create itinerary'}).click();
 await expect(page.getByRole('heading',{name:'Rif weekend'})).toBeVisible();await page.getByRole('button',{name:'Add activity'}).first().click();await page.getByLabel('Activity name').fill('Walk the medina');await page.getByLabel('Estimated cost').fill('30');await page.getByRole('button',{name:'Save activity'}).click();await expect(page.getByText('Walk the medina')).toBeVisible();
 await page.getByRole('button',{name:'Budget',exact:true}).click();await page.getByLabel('Expense description').fill('Train');await page.getByLabel('Amount',{exact:true}).fill('22');await page.getByRole('button',{name:'Add expense'}).click();await expect(page.getByText('Train · USD 22')).toBeVisible();
 await page.reload();await expect(page.getByText('Walk the medina')).toBeVisible();
});
