import {expect,it} from 'vitest';
import {companyCreate} from '../../../../packages/contracts/src/companies';
import {requireGlobalPermission,type AccessContext} from '../../src/authorization/policy';
it('normalizes valid RUT and rejects invalid or injected fields',()=>{
 expect(companyCreate.parse({name:' Empresa ',rut:'12.345.678-5'})).toMatchObject({name:'Empresa',rut:'123456785'});
 for(const rut of ['12345678-0','abc123456785',''])expect(companyCreate.safeParse({name:'Empresa',rut}).success).toBe(false);
 expect(companyCreate.safeParse({name:'Empresa',rut:'123456785',globalRole:'admin'}).success).toBe(false);
});
it('never promotes area grants to global grants',()=>{
 const context:AccessContext={userId:'staff',kind:'internal',globalRole:'none',authorizationVersion:1,memberships:[{areaId:'a',roleId:'r',permissions:['companies.read']}]};
 expect(()=>requireGlobalPermission(context,'companies.read')).toThrow();
 expect(()=>requireGlobalPermission({...context,globalPermissions:['companies.read']},'companies.read')).not.toThrow();
 expect(()=>requireGlobalPermission({...context,kind:'client',globalPermissions:['companies.read']},'companies.read')).toThrow();
});
