import {pagination} from './common';
export const clientPagination=pagination.pick({page:true,pageSize:true});
export type ClientProjectList={items:{id:string;title:string}[];total:number;page:number;pageSize:number};
export type PublishedDocument={id:string;displayName:string};
export type ClientProgress={projectId:string;title:string;page:number;pageSize:number;total:number;publications:{id:string;areaLabel:string|null;title:string;summary:string;progressPercent:number;publishedAt:string;documents:PublishedDocument[]}[]};
