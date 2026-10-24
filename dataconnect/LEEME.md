# SQL Connect (Data Connect) – Apiarios Carrión

Esquema y consultas listos, **todavía sin conectar a la app** (la app sigue usando Firestore).
Se generan con `node scripts/gen-dataconnect.mjs` (no editar los .gql a mano).

## Desplegar (una sola vez, desde una computadora)

1. En la consola de Firebase: plan Blaze + SQL Connect → "Comenzar" (crea la instancia Cloud SQL).
   Anota la región y el nombre de la instancia y ponlos en `dataconnect.yaml` (`location`, `instanceId`).
2. `npm i -g firebase-tools` y `firebase login`
3. En la carpeta del repo: `firebase use <id-del-proyecto>`
4. `firebase deploy --only dataconnect` (acepta migrar el esquema cuando lo pregunte)
5. Para probar: `firebase dataconnect:sdk:generate`

Seguridad: toda fila lleva `ownerUid = auth.uid` y las consultas filtran por ese valor; tienda y administradores se validan con la tabla `AdminEmail` (equivale a `config/admins`).
