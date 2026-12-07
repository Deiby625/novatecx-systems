import {describe,it,expect} from 'vitest';
import {requirePermission,requireArea,type AccessContext} from '../../apps/api-ordenes/src/authorization/policy';
const context:AccessContext={userId:'u',kind:'internal',globalRole:'none',authorizationVersion:1,memberships:[{areaId:'networks',roleId:'supervisor',permissions:['projects.read']},{areaId:'it',roleId:'technician',permissions:[]}]};
describe('area authorization',()=>{
 it('allows explicit grant in correct area',()=>expect(()=>requirePermission(context,'projects.read','networks')).not.toThrow());
 it('does not combine privileges across areas',()=>expect(()=>requirePermission(context,'projects.read','it')).toThrow());
 it('does not treat missing area as wildcard',()=>expect(()=>requirePermission(context,'projects.read')).toThrow());
 it('does not reveal inaccessible area',()=>expect(()=>requireArea(context,'electrical')).toThrow('NOT_FOUND'));
 it('denies unknown capabilities',()=>expect(()=>requirePermission(context,'users.manage','networks')).toThrow());
 it('allows global admin scope',()=>expect(()=>requireArea({...context,globalRole:'admin'},'electrical')).not.toThrow());
});
