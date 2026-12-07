import {expect,it} from 'vitest';
import {projectCreate,projectUpdate,projectAreasUpdate,projectContactUpdate,projectQuery} from '@novatecx/contracts';
const id=crypto.randomUUID();
it('bounds project fields, enforces required company/areas and dates, and rejects changing company',()=>{
 const input={name:'Proyecto',companyId:id,areaIds:[id]};expect(projectCreate.safeParse(input).success).toBe(true);
 for(const patch of [{companyId:undefined},{areaIds:[]},{areaIds:[id,id]},{name:' '},{name:'a'.repeat(161)},{code:'a'.repeat(61)},{description:'a'.repeat(4001)},{startDate:'2026-12-04',endDate:'2026-01-01'}])expect(projectCreate.safeParse({...input,...patch}).success).toBe(false);
 expect(projectUpdate.safeParse({version:1,companyId:id}).success).toBe(false);expect(projectAreasUpdate.safeParse({version:1,areaIds:[]}).success).toBe(false);expect(projectContactUpdate.safeParse({version:1,projectAreaId:null}).success).toBe(true);expect(projectQuery.safeParse({pageSize:1000}).success).toBe(false);
});
