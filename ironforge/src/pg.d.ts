declare module "*/pg.mjs" { export function openDatabase(dir?: string): Promise<any>; export function callRpc(db: any, uid: string | null, name: string, args?: object): Promise<any>; }
