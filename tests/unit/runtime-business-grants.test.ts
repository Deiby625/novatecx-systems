import {expect,it,vi} from 'vitest';
import type pg from 'pg';
import {grantBusinessRuntime} from '../../packages/database/src/runtime-business-grants';
it('never grants permissions across databases or to the owner',async()=>{
 const query=vi.fn();const client={query} as unknown as Pick<pg.PoolClient,'query'>;
 for(const target of [undefined,'postgres://app@localhost:5432/other','postgres://owner@localhost:5432/test'])expect(await grantBusinessRuntime(client,'postgres://owner@localhost:5432/test',target)).toBe(false);
 expect(query).not.toHaveBeenCalled();
});
it('only grants business DML and read-only permission catalog to the configured runtime role',async()=>{
 const query=vi.fn();const client={query} as unknown as Pick<pg.PoolClient,'query'>;
 expect(await grantBusinessRuntime(client,'postgres://owner@localhost:5432/test','postgres://app@localhost:5432/test')).toBe(true);
 expect(query.mock.calls.map(c=>c[0])).toEqual(['GRANT SELECT, INSERT, UPDATE ON TABLE company TO "app"','GRANT SELECT, INSERT, UPDATE ON TABLE company_contact TO "app"','GRANT SELECT, INSERT, UPDATE ON TABLE project TO "app"','GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE project_area, project_contact TO "app"','GRANT SELECT, INSERT ON TABLE contact_client_link TO "app"','GRANT SELECT, INSERT, UPDATE ON TABLE client_project TO "app"','GRANT SELECT ON TABLE global_permission TO "app"','GRANT SELECT, INSERT, DELETE ON TABLE user_global_permission TO "app"','GRANT EXECUTE ON FUNCTION novatecx_valid_rut(text) TO "app"']);
});

