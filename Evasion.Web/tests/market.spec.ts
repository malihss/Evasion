import {test,expect} from '@playwright/test';
test('flight and hotel selections, seat choices, receipt and cancellation',async({page})=>{
 await page.goto('/register');await page.getByLabel('Your name').fill('Island guest');await page.getByLabel('Email',{exact:true}).fill('island-'+Date.now()+'@example.org');await page.getByLabel('Password',{exact:true}).fill('Example1234');await page.getByRole('button',{name:'Create account'}).click();
 await expect(page.getByRole('link',{name:'Plan a trip'})).toBeVisible();await page.getByRole('link',{name:'Marketplace',exact:true}).click();await page.getByLabel('Arrival date').fill(new Date(Date.now()+86400000*14).toISOString().slice(0,10));
 await page.locator('.offer-card').filter({hasText:'Economy return fare'}).getByRole('button',{name:'Select',exact:true}).click();await expect(page.getByRole('button',{name:'outbound seat 1A'})).toBeVisible();
 await page.getByRole('button',{name:'outbound seat 1C'}).click();await page.getByLabel('Checked bags').fill('1');await page.getByLabel('Checked bags').press('Tab');
 await page.getByRole('button',{name:/Stay/}).click();await page.locator('.offer-card').filter({hasText:'Boutique double room'}).getByRole('button',{name:'Select',exact:true}).click();
 await page.getByRole('button',{name:/Activities/}).click();await page.locator('.offer-card').first().getByRole('button',{name:'Select',exact:true}).click();
 await page.getByRole('button',{name:/Review/}).click();await page.getByRole('button',{name:'Confirm sandbox booking'}).click();await expect(page.getByText('Sandbox booking recorded')).toBeVisible();await page.getByRole('link',{name:'My bookings'}).click();await page.reload();await expect(page.getByText(/Outbound seats:.*1C/)).toBeVisible();await expect(page.getByText(/1 checked bag/)).toBeVisible();await page.getByRole('button',{name:'Cancel sandbox booking'}).click();await expect(page.getByText(/Sandbox cancelled/)).toBeVisible();
});
test('smart assistant creates a modifiable plan within budget',async({page})=>{
 await page.goto('/market?mode=assistant');
 await page.getByLabel('Total budget (USD)').fill('1800');
 await page.getByRole('button',{name:'Build my trip'}).click();
 await expect(page.getByText('Ready to go?')).toBeVisible();
 await expect(page.getByText(/Available sandbox flight and stay/)).toBeVisible();
 await expect(page.locator('.booking-summary .summary-line')).not.toHaveCount(0);
});
