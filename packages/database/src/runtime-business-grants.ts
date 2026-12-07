import type pg from 'pg';
/** Grant only privileges needed by this increment, never schema ownership. */
export async function grantBusinessRuntime(client:Pick<pg.PoolClient,'query'>,migrationUrl:string,runtimeUrl:string|undefined){
 if(!runtimeUrl)return false;
 const owner=new URL(migrationUrl),runtime=new URL(runtimeUrl);
 if(owner.hostname!==runtime.hostname||owner.port!==runtime.port||owner.pathname!==runtime.pathname)return false;
 const role=decodeURIComponent(runtime.username);if(!role||role===decodeURIComponent(owner.username))return false;
 const identifier='"'+role.replaceAll('"','""')+'"';
 await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE company TO '+identifier);
 await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE company_contact TO '+identifier);
 await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE project TO '+identifier);
 await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE project_area, project_contact TO '+identifier);
 await client.query('GRANT SELECT, INSERT ON TABLE contact_client_link TO '+identifier);
 await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE client_project TO '+identifier);
 await client.query('GRANT SELECT ON TABLE global_permission TO '+identifier);
 await client.query('GRANT SELECT, INSERT, DELETE ON TABLE user_global_permission TO '+identifier);
 await client.query('GRANT EXECUTE ON FUNCTION novatecx_valid_rut(text) TO '+identifier);
 return true;
}
