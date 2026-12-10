import {test,expect} from '@playwright/test';
test('partner portals, role redirects, and client receives a bookable professional proposal',async({page,request})=>{
 const password=process.env.Demo__Password;test.skip(!password,'Requires demo password');
 const user=await request.post('/api/auth/register',{data:{displayName:'Concierge traveler',email:'concierge-'+Date.now()+'@example.org',password:'Example1234'}});
 const account=await user.json();const auth={Authorization:'Bearer '+account.token};
 const partners=await(await request.get('/api/market/partners')).json();
 const agency=partners.find((p:any)=>p.role==='Agency');
 const date=new Date(Date.now()+86400000*30).toISOString().slice(0,10);
 expect((await request.post('/api/market/journey-requests',{headers:auth,data:{partnerId:agency.userId,slug:'santorini',date,nights:3,travelers:2,budget:2000,preferences:'A sunny getaway'}})).ok()).toBeTruthy();
 await page.goto('/sign-in');await page.getByLabel('Email',{exact:true}).fill('agency@evasion.example');await page.getByLabel('Password',{exact:true}).fill(password!);await page.getByRole('button',{name:'Sign in'}).click();await expect(page).toHaveURL(/\/agency$/);
 await page.getByRole('button',{name:'Client requests'}).click();const card=page.locator('.request-card').filter({hasText:'A sunny getaway'});
 await card.getByRole('textbox',{name:'Write or revise the proposal'}).fill('A flight and stay for three nights');
 await card.getByLabel(/Economy return fare/).check();await card.getByLabel(/Classic city room/).check();await card.getByRole('button',{name:'Send proposal'}).click();await expect(card.getByText('Proposal received')).toBeVisible();
 const list=await(await request.get('/api/market/journey-requests',{headers:auth})).json();expect(list[0].proposalListingIds).toHaveLength(2);
 await page.getByRole('button',{name:'Sign out'}).click();
 for(const role of ['guide','admin']){
   await page.goto('/sign-in');await page.getByLabel('Email',{exact:true}).fill(role+'@evasion.example');await page.getByLabel('Password',{exact:true}).fill(password!);await page.getByRole('button',{name:'Sign in'}).click();await expect(page).toHaveURL(new RegExp('/'+role+'$'));await expect(page.locator('.portal-sidebar')).toBeVisible();await page.getByRole('button',{name:'Sign out'}).click();
 }
 await page.goto('/portals');await expect(page.locator('.portal-card')).toHaveCount(4);
});
