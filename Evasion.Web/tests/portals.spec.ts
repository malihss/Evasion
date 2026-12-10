import {test,expect,APIRequestContext} from '@playwright/test';
async function register(api:APIRequestContext,tag:string){
 const res=await api.post('/api/auth/register',{data:{displayName:tag,email:tag+Date.now()+'@example.org',password:'Example1234'}});
 expect(res.ok()).toBeTruthy();const a=await res.json();return {Authorization:'Bearer '+a.token};
}
test('client cannot access administration and chat needs host acceptance',async({request})=>{
 const host=await register(request,'Host');const guest=await register(request,'Visitor');
 expect((await request.get('/api/market/admin',{headers:guest})).status()).toBe(403);
 expect((await request.post('/api/community/posts',{headers:host,data:{kind:'Companion',slug:'kyoto',title:'Kyoto walk',body:'Meet at the garden gate.',budget:30,date:'2027-03-08'}})).ok()).toBeTruthy();
 const post=(await(await request.get('/api/community/posts')).json())[0];
 expect((await request.post('/api/community/posts/'+post.id+'/join',{headers:guest})).ok()).toBeTruthy();
 const req=(await(await request.get('/api/community/requests',{headers:host})).json())[0];const url='/api/community/requests/'+req.id;
 expect((await request.get(url+'/messages',{headers:guest})).status()).toBe(403);
 expect((await request.post(url+'/accept',{headers:host})).ok()).toBeTruthy();
 expect((await request.post(url+'/messages',{headers:guest,data:{text:'See you on Saturday'}})).ok()).toBeTruthy();
 expect((await(await request.get(url+'/messages',{headers:host})).json())[0].body).toBe('See you on Saturday');
 expect((await request.post('/api/community/block/'+post.authorId,{headers:guest})).ok()).toBeTruthy();
 expect((await request.get(url+'/messages',{headers:guest})).status()).toBe(403);
});
test('approved guide publishes a tour and administrator verifies an agency',async({request})=>{
 const password=process.env.Demo__Password;test.skip(!password,'Requires the private demo password');
 const login=async(role:string)=>{const r=await request.post('/api/auth/login',{data:{email:role+'@evasion.example',password}});return {Authorization:'Bearer '+(await r.json()).token};};
 const guide=await login('guide'),admin=await login('admin'),agency=await register(request,'Agency');
 expect((await request.post('/api/market/apply',{headers:agency,data:{role:'Agency',name:'Rif Travel',biography:'Small groups',languages:'French'}})).ok()).toBeTruthy();
 const a=(await(await request.get('/api/market/admin',{headers:admin})).json()).partners.find((p:{name:string})=>p.name==='Rif Travel');
 expect((await request.post('/api/market/admin/verify/'+a.userId,{headers:admin})).ok()).toBeTruthy();
 expect((await request.get('/api/market/desk',{headers:agency})).ok()).toBeTruthy();
 const offer={slug:'kyoto',kind:'Guide',title:'Kyoto gardens',description:'A morning walk',price:50,capacity:4,from:'2027-01-01',until:'2027-12-31'};
 expect((await request.post('/api/market/listings',{headers:guide,data:offer})).ok()).toBeTruthy();
 expect((await(await request.get('/api/market/listings?slug=kyoto&kind=Guide')).json()).some((o:{title:string})=>o.title===offer.title)).toBeTruthy();
});
