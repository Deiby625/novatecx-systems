import { expect, it } from 'vitest';
import { invitationInput } from '../../packages/contracts/src/access';
import { pagination, profileUpdate } from '../../packages/contracts/src/common';
it('normalizes email without changing aliases', () => {
  expect(invitationInput.parse({ name:' Ana ',email:' ANA+REDES@EXAMPLE.COM ',kind:'internal',globalRole:'none',memberships:[] }).email).toBe('ana+redes@example.com');
});
it('rejects privilege injection in a profile update', () => {
  expect(profileUpdate.safeParse({ name:'Ana',version:1,globalRole:'admin' }).success).toBe(false);
  expect(profileUpdate.safeParse({ name:' ',version:1 }).success).toBe(false);
});
it('bounds pagination and uses a deterministic default', () => {
  expect(pagination.parse({})).toMatchObject({page:1,pageSize:25,sort:'name',direction:'asc'});
  for(const value of [{page:0},{pageSize:1000},{q:'x'.repeat(101)},{sort:'password'}])expect(pagination.safeParse(value).success).toBe(false);
});
it('rejects client privileges and duplicate area memberships', () => {
  const areaId='30fe305f-55a3-4dc8-bc6c-aaef45d3823c';
  const base={name:'Client',email:'client@example.test',kind:'client',globalRole:'none',memberships:[]};
  expect(invitationInput.safeParse({...base,globalRole:'admin'}).success).toBe(false);
  expect(invitationInput.safeParse({...base,memberships:[{areaId,roleCode:'technician'}]}).success).toBe(false);
  expect(invitationInput.safeParse({...base,kind:'internal',memberships:[{areaId,roleCode:'technician'},{areaId,roleCode:'supervisor'}]}).success).toBe(false);
});
