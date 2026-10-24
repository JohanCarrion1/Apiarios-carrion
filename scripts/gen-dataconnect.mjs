import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dataconnect');
mkdirSync(join(root, 'schema'), { recursive: true });
mkdirSync(join(root, 'connector'), { recursive: true });

const T = (name, singular, plural, scope, fields, opts = {}) => ({ name, singular, plural, scope, fields, ...opts });

const tables = [
  T('Apiary', 'apiary', 'apiaries', 'user', 'name:String!,location:String,address:String,lat:Float,lng:Float,altitud:Float,hiveTypes:Any,fotos:Any'),
  T('Hive', 'hive', 'hives', 'apiary', 'code:String!,name:String,location:String,entityType:String,status:String!,hasQueen:Boolean,queenYear:Int,queenMarkColor:String,queenInfo:Any,notes:String,fotos:Any,hiveType:String,colonyOrigin:String,installedAt:String,entranceFacing:String,transferida:Boolean,apiarioOriginal:String,fechaTransferencia:String,motivoTransferencia:String,equipamiento:Any'),
  T('Inspection', 'inspection', 'inspections', 'apiary', 'hiveId:String!,entityType:String,date:String!,queenSeen:Boolean,brood:Int,honey:Int,varroa:Float,calm:Int,note:String,framesMounted:Int,framesWorked:Int,framesWithBees:Int,broodPattern:String,hasSupers:Boolean,honeyArc:Boolean,fotos:Any,photos:Any,aiAnalysis:Any'),
  T('Treatment', 'treatment', 'treatments', 'apiary', 'hiveId:String!,product:String!,dose:String,startDate:String!,endDate:String,waitingDays:Int,notes:String'),
  T('Task', 'task', 'tasks', 'apiary', 'title:String!,description:String,hiveId:String,dueDate:String!,priority:String,tipo:String,recurrencia:Int,asignado:String,estado:String,completed:Boolean,completedAt:String'),
  T('Harvest', 'harvest', 'harvests', 'apiary', 'hiveId:String,harvestDate:String,honeyKg:Float,pollenKg:Float,propolisG:Float,waxG:Float,quality:String,notes:String'),
  T('BreedingLot', 'breedingLot', 'breedingLots', 'apiary', 'tipo:String!,coloniaDonante:String,coloniasReceptoras:Any,fechaInicio:String,cantidadPortacupulas:Int,marco:Any,fechaEnjauladoEstimada:String,fechaNacimientoEstimada:String,metodoRetiro:String,estado:String!,notas:String,fotos:Any,estadoHistorial:Any,aiAnalysis:Any,aiFotosAnalizadas:Any,registros:Any,aceptadas:Int,totalCeldas:Int,porcentaje:Float,aceptacionNotas:String,aceptacionFecha:String'),
  T('Queen', 'queen', 'queens', 'apiary', 'hiveId:String!,fechaNacimiento:String,origen:String,loteId:String,colorAnio:String,lineaGenetica:String,caracteristicas:Any,estado:String,fechaCambio:String,notas:String'),
  T('QueenChange', 'queenChange', 'queenChanges', 'apiary', 'hiveId:String!,queenId:String,fecha:String,razon:String,nota:String'),
  T('Fecundador', 'fecundador', 'fecundadores', 'apiary', 'code:String!,name:String,location:String,breedingLotId:String,queenState:String,fechaCelda:String,fechaNacimiento:String,fechaFecundacion:String,fechaPuesta:String,notes:String,estado:String,promotion:Any,proximaRevision:String,fotos:Any,photos:Any,historial:Any'),
  T('CuadernoEntry', 'cuadernoEntry', 'cuadernoEntries', 'apiary', 'date:String,text:String,type:String,breedingLotId:String'),
  T('CuadernoInspection', 'cuadernoInspection', 'cuadernoInspections', 'apiary', 'date:String,hiveId:String'),
  T('CalendarEvent', 'calendarEvent', 'calendarEvents', 'apiary', 'type:String,title:String!,description:String,date:String!,time:String,hiveId:String,priority:String,completed:Boolean,color:String,recurrence:Any,reminders:Any,isRecurrentInstance:Boolean,parentEventId:String,recurringTaskId:String'),
  T('RecurringTask', 'recurringTask', 'recurringTasks', 'apiary', 'title:String!,description:String,frequency:String,intervalDays:Int,season:String,startDate:String,materializeAll:Boolean,active:Boolean'),
  T('FloweringEntry', 'floweringEntry', 'floweringEntries', 'apiary', 'apiaryName:String,species:String!,startMonth:Int,endMonth:Int,notes:String,color:String,active:Boolean'),
  T('EventTemplate', 'eventTemplate', 'eventTemplates', 'apiary', 'name:String!,type:String,title:String,description:String,color:String'),
  T('TrapBox', 'trapBox', 'trapBoxes', 'apiary', 'name:String!,type:String,lat:Float,lng:Float,dms:String,status:String,installedDate:String,lastBaitCheck:String,nextBaitCheck:String,captures:Any,notes:String'),
  T('InventoryItem', 'inventoryItem', 'inventoryItems', 'user', 'nombre:String!,categoria:String,cantidadTotal:Float,cantidadEnUso:Float,umbralAlerta:Float,unidad:String,proveedor:String,fechaVencimiento:String,notas:String,movimientos:Any'),
  T('TransferRecord', 'transferRecord', 'transferRecords', 'user', 'hiveId:String,desdeApiario:String,haciaApiario:String,fecha:String,motivo:String'),
  T('AppNotification', 'appNotification', 'appNotifications', 'user', 'type:String,title:String,description:String,hiveId:String,eventId:String,severity:String,read:Boolean,emitidaEn:String'),
  T('FinanceEntry', 'financeEntry', 'financeEntries', 'user', 'fecha:String,tipo:String,monto:Float,concepto:String,categoria:String'),
  T('PollinationContract', 'pollinationContract', 'pollinationContracts', 'user', 'clienteNombre:String,clienteTelefono:String,cultivo:String,cantidadColmenas:Int,colmenasAsignadas:Any,fechaInicio:String,fechaFin:String,ubicacion:String,precioPorColmena:Float,total:Float,estado:String,notas:String'),
  T('UserSettings', 'userSettings', 'userSettingsList', 'self', 'settings:Any,notificationSettings:Any,harvestUnit:String,annualGoal:Float,basePrice:Float,conversacionesIA:Any,displayName:String,phone:String,photoUrl:String'),
];

const EXTRA = 'extra: Any';
const cap = (x) => x[0].toUpperCase() + x.slice(1);
const GQL = (f) => f.split(',').map((x) => x.split(':'));

let schema = `# Generado por scripts/gen-dataconnect.mjs. No editar a mano: edita el script y vuelve a generarlo.\n# Todas las filas son del usuario que las crea (ownerUid = auth.uid) y solo ese usuario las lee.\n\n`;
let q = `# Generado por scripts/gen-dataconnect.mjs.\n\n`;

const cols = (t) => GQL(t.fields).map(([n]) => n).concat('extra', 'createdAt', 'updatedAt');
const vars = (t) => GQL(t.fields).map(([n, ty]) => `$${n}: ${ty}`).concat('$extra: Any');

for (const t of tables) {
  schema += `type ${t.name} @table(singular: "${t.singular}", plural: "${t.plural}", key: "id") {\n`;
  schema += t.scope === 'self' ? `  id: String! @default(expr: "auth.uid")\n` : `  id: String!\n`;
  schema += `  ownerUid: String! @default(expr: "auth.uid")\n`;
  if (t.scope === 'apiary') schema += `  apiary: Apiary!\n`;
  for (const [n, ty] of GQL(t.fields)) schema += `  ${n}: ${ty}\n`;
  schema += `  ${EXTRA}\n  createdAt: Timestamp! @default(expr: "request.time")\n  updatedAt: Timestamp! @default(expr: "request.time")\n}\n\n`;

  const P = t.name;
  const sel = ['id', ...(t.scope === 'apiary' ? ['apiaryId'] : []), ...cols(t)].join('\n    ');
  const owner = `ownerUid: {eq_expr: "auth.uid"}`;
  if (t.scope === 'self') {
    q += `query Get${P} @auth(level: USER) {\n  ${t.singular}(key: {id_expr: "auth.uid"}) {\n    ${sel}\n  }\n}\n\n`;
    q += `mutation Save${P}(${vars(t).join(', ')}) @auth(level: USER) {\n  ${t.singular}_upsert(data: {\n    id_expr: "auth.uid"\n    ownerUid_expr: "auth.uid"\n    updatedAt_expr: "request.time"\n${GQL(t.fields).map(([n]) => `    ${n}: $${n}`).join('\n')}\n    extra: $extra\n  })\n}\n\n`;
    continue;
  }
  if (t.scope === 'apiary') {
    q += `query List${cap(t.plural)}($apiaryId: String!) @auth(level: USER) {\n  ${t.plural}(where: {apiaryId: {eq: $apiaryId}, ${owner}}, orderBy: [{createdAt: ASC}]) {\n    ${sel}\n  }\n}\n\n`;
    q += `mutation Save${P}($id: String!, $apiaryId: String!, ${vars(t).join(', ')}) @auth(level: USER) {\n  ${t.singular}_upsert(data: {\n    id: $id\n    ownerUid_expr: "auth.uid"\n    apiaryId: $apiaryId\n    updatedAt_expr: "request.time"\n${GQL(t.fields).map(([n]) => `    ${n}: $${n}`).join('\n')}\n    extra: $extra\n  })\n}\n\n`;
  } else {
    q += `query List${cap(t.plural)} @auth(level: USER) {\n  ${t.plural}(where: {${owner}}, orderBy: [{createdAt: ASC}]) {\n    ${sel}\n  }\n}\n\n`;
    q += `mutation Save${P}($id: String!, ${vars(t).join(', ')}) @auth(level: USER) {\n  ${t.singular}_upsert(data: {\n    id: $id\n    ownerUid_expr: "auth.uid"\n    updatedAt_expr: "request.time"\n${GQL(t.fields).map(([n]) => `    ${n}: $${n}`).join('\n')}\n    extra: $extra\n  })\n}\n\n`;
  }
  q += `mutation Delete${P}($id: String!) @auth(level: USER) {\n  ${t.singular}_deleteMany(where: {id: {eq: $id}, ${owner}})\n}\n\n`;
}

const children = tables.filter((t) => t.scope === 'apiary');
q += `mutation DeleteApiaryCascade($apiaryId: String!) @auth(level: USER) @transaction {\n${children.map((t) => `  del${t.name}: ${t.singular}_deleteMany(where: {apiaryId: {eq: $apiaryId}, ownerUid: {eq_expr: "auth.uid"}})`).join('\n')}\n  delApiary: apiary_deleteMany(where: {id: {eq: $apiaryId}, ownerUid: {eq_expr: "auth.uid"}})\n}\n\n`;

schema += `type AdminEmail @table(singular: "adminEmail", plural: "adminEmails", key: "id") {\n  id: String!\n  addedBy: String\n  createdAt: Timestamp! @default(expr: "request.time")\n}\n\n`;
schema += `type StoreProduct @table(singular: "storeProduct", plural: "storeProducts", key: "id") {\n  id: String!\n  nombre: String!\n  categoria: String!\n  subcategoria: String\n  precio: Float\n  unidad: String\n  descripcion: String\n  stock: Int\n  imageUrl: String\n  activo: Boolean\n  badge: String\n  consultarPrecio: Boolean\n  createdAt: Timestamp! @default(expr: "request.time")\n  updatedAt: Timestamp! @default(expr: "request.time")\n}\n\n`;
schema += `type Pedido @table(singular: "pedido", plural: "pedidos", key: "id") {\n  id: String!\n  clienteUid: String! @default(expr: "auth.uid")\n  clienteEmail: String\n  cliente: Any\n  productos: Any\n  total: Float\n  comprobantePago: Any\n  metodoPago: String\n  mpPaymentId: String\n  mpStatus: String\n  estado: String\n  motivoRechazo: String\n  historial: Any\n  fechaCreacion: String\n  createdAt: Timestamp! @default(expr: "request.time")\n  updatedAt: Timestamp! @default(expr: "request.time")\n}\n\n`;
schema += `type Cotizacion @table(singular: "cotizacion", plural: "cotizaciones", key: "id") {\n  id: String!\n  fecha: String\n  validezDias: Int\n  clienteNombre: String\n  clienteTelefono: String\n  notas: String\n  productos: Any\n  total: Float\n  estado: String\n  adminEmail: String\n  historial: Any\n  createdAt: Timestamp! @default(expr: "request.time")\n  updatedAt: Timestamp! @default(expr: "request.time")\n}\n`;

const ADMIN = `@auth(level: USER, expr: "auth.token.email_verified == true") @transaction {\n  query @redact {\n    adminEmail(key: {id_expr: "auth.token.email"}) @check(expr: "this != null", message: "No eres administrador")\n  }`;
const prodVars = '$nombre: String!, $categoria: String!, $subcategoria: String, $precio: Float, $unidad: String, $descripcion: String, $stock: Int, $imageUrl: String, $activo: Boolean, $badge: String, $consultarPrecio: Boolean';
const prodData = 'nombre categoria subcategoria precio unidad descripcion stock imageUrl activo badge consultarPrecio'.split(' ').map((n) => `    ${n}: $${n}`).join('\n');
const pedSel = 'id clienteUid clienteEmail cliente productos total comprobantePago metodoPago mpPaymentId mpStatus estado motivoRechazo historial fechaCreacion createdAt';
const cotSel = 'id fecha validezDias clienteNombre clienteTelefono notas productos total estado adminEmail historial createdAt';

q += `# ---- Tienda ----\n\nquery ListStoreProducts @auth(level: PUBLIC) {\n  storeProducts(orderBy: [{createdAt: ASC}]) {\n    id nombre categoria subcategoria precio unidad descripcion stock imageUrl activo badge consultarPrecio\n  }\n}\n\n`;
q += `mutation SaveStoreProduct($id: String!, ${prodVars}) ${ADMIN}\n  storeProduct_upsert(data: {\n    id: $id\n    updatedAt_expr: "request.time"\n${prodData}\n  })\n}\n\n`;
q += `mutation DeleteStoreProduct($id: String!) ${ADMIN}\n  storeProduct_delete(key: {id: $id})\n}\n\n`;
q += `query ListMyPedidos @auth(level: USER) {\n  pedidos(where: {clienteUid: {eq_expr: "auth.uid"}}, orderBy: [{createdAt: DESC}]) {\n    ${pedSel}\n  }\n}\n\n`;
q += `mutation CreatePedido($id: String!, $clienteEmail: String, $cliente: Any, $productos: Any, $total: Float, $comprobantePago: Any, $metodoPago: String, $historial: Any, $fechaCreacion: String) @auth(level: USER) {\n  pedido_insert(data: {\n    id: $id\n    clienteUid_expr: "auth.uid"\n    clienteEmail: $clienteEmail\n    cliente: $cliente\n    productos: $productos\n    total: $total\n    comprobantePago: $comprobantePago\n    metodoPago: $metodoPago\n    estado: "pendiente"\n    historial: $historial\n    fechaCreacion: $fechaCreacion\n  })\n}\n\n`;
q += `query AdminListPedidos @auth(level: USER, expr: "auth.token.email_verified == true") {\n  adminEmail(key: {id_expr: "auth.token.email"}) { id }\n  pedidos(orderBy: [{createdAt: DESC}]) {\n    ${pedSel}\n  }\n}\n\n`;
q += `mutation AdminUpdatePedido($id: String!, $estado: String!, $motivoRechazo: String, $historial: Any) ${ADMIN}\n  pedido_update(key: {id: $id}, data: {estado: $estado, motivoRechazo: $motivoRechazo, historial: $historial, updatedAt_expr: "request.time"})\n}\n\n`;
q += `query AdminListCotizaciones @auth(level: USER, expr: "auth.token.email_verified == true") {\n  adminEmail(key: {id_expr: "auth.token.email"}) { id }\n  cotizaciones(orderBy: [{createdAt: DESC}]) {\n    ${cotSel}\n  }\n}\n\n`;
q += `mutation AdminSaveCotizacion($id: String!, $fecha: String, $validezDias: Int, $clienteNombre: String, $clienteTelefono: String, $notas: String, $productos: Any, $total: Float, $estado: String, $historial: Any) ${ADMIN}\n  cotizacion_upsert(data: {\n    id: $id\n    fecha: $fecha\n    validezDias: $validezDias\n    clienteNombre: $clienteNombre\n    clienteTelefono: $clienteTelefono\n    notas: $notas\n    productos: $productos\n    total: $total\n    estado: $estado\n    adminEmail_expr: "auth.token.email"\n    historial: $historial\n    updatedAt_expr: "request.time"\n  })\n}\n\n`;
q += `# ---- Administradores ----\n\nquery IsAdmin @auth(level: USER, expr: "auth.token.email_verified == true") {\n  adminEmail(key: {id_expr: "auth.token.email"}) { id }\n}\n\n`;
q += `query ListAdmins @auth(level: USER, expr: "auth.token.email_verified == true") {\n  adminEmail(key: {id_expr: "auth.token.email"}) { id }\n  adminEmails(orderBy: [{createdAt: ASC}]) { id addedBy createdAt }\n}\n\n`;
q += `mutation AddAdmin($email: String!) ${ADMIN}\n  adminEmail_upsert(data: {id: $email, addedBy_expr: "auth.token.email"})\n}\n\n`;
q += `mutation RemoveAdmin($email: String!) ${ADMIN}\n  adminEmail_delete(key: {id: $email})\n}\n\n`;
q += `# El dueño por defecto se registra solo la primera vez (equivale a DEFAULT_OWNER_EMAIL en src/config.ts).\nmutation BootstrapOwner @auth(level: USER, expr: "auth.token.email_verified == true && auth.token.email == 'carrionvegajohanedinson@gmail.com'") {\n  adminEmail_upsert(data: {id: "carrionvegajohanedinson@gmail.com", addedBy: "owner"})\n}\n`;

writeFileSync(join(root, 'schema', 'schema.gql'), schema);
writeFileSync(join(root, 'connector', 'queries.gql'), q);
writeFileSync(join(root, 'dataconnect.yaml'), `specVersion: "v1"\nserviceId: "apiarios-carrion"\nlocation: "us-east4"\nschema:\n  source: "./schema"\n  datasource:\n    postgresql:\n      database: "apiarios_carrion"\n      cloudSql:\n        instanceId: "apiarios-carrion-sql"\nconnectorDirs: ["./connector"]\n`);
writeFileSync(join(root, 'connector', 'connector.yaml'), `connectorId: "default"\ngenerate:\n  javascriptSdk:\n    outputDir: "../../src/dataconnect-generated"\n    package: "@dataconnect/generated"\n    packageJsonDir: "../.."\n`);
console.log('tablas:', tables.length + 4);
