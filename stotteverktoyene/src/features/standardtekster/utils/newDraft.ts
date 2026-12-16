// «Ny standardtekst» lever bare i nettleseren til den lagres første gang. Da blir det aldri
// liggende tomme dokumenter i databasen hvis noen angrer eller nettleseren krasjer.
export const LOCAL_NEW_STANDARDTEKST_ID = "__ny-standardtekst__";

export const isLocalNewStandardtekstId = (id: string | null | undefined): boolean =>
  id === LOCAL_NEW_STANDARDTEKST_ID;
