import {test,expect} from '@playwright/test';
test('search, register, save a destination, restore session and sign out',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:/world is/})).toBeVisible();
 await page.getByPlaceholder('City, country or region').fill('Morocco');await page.getByRole('button',{name:'Explore'}).click();
 await expect(page.locator('.card')).toHaveCount(2);await page.locator('.card').filter({hasText:'Chefchaouen'}).click();
 await page.getByRole('button',{name:'Save to wishlist'}).click();await page.getByText('New to Évasion? Create an account').click();
 await page.getByLabel('Your name').fill('Atlas visitor');await page.getByLabel('Email',{exact:true}).fill('atlas-'+Date.now()+'@example.org');await page.getByLabel('Password',{exact:true}).fill('Example1234');
 await page.getByRole('button',{name:'Create account'}).click();await page.getByRole('button',{name:'Save to wishlist'}).click();await expect(page.getByRole('button',{name:'Remove from wishlist'})).toBeVisible();
 await page.getByText('My journeys',{exact:true}).click();await expect(page.locator('.card')).toContainText('Chefchaouen');await page.reload();await expect(page.locator('.card')).toContainText('Chefchaouen');
 await page.getByRole('button',{name:'Sign out'}).click();await expect(page.getByRole('link',{name:'Sign in ↗'})).toBeVisible();await page.goto('/workspace');await expect(page).toHaveURL(/sign-in/);
});
