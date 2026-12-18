// gjsify's `&optional` form: the namespace, or `undefined` where libpriel is not installed. Typed
// structurally in `frontends/gui/priel.ts`, so no generated Priel types are needed.
declare module 'gi://Priel?version=0&optional' {
  const Priel: object | undefined;
  export default Priel;
}
