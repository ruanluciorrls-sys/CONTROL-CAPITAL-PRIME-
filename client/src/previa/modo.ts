// Somente o build isolado passa pelo servidor da prévia. Nunca habilitar por URL.
export const emPrevia = import.meta.env.MODE === "previa";

// O tema não concede acesso e não intercepta gravações.
export const visualPrime = emPrevia || import.meta.env.PROD;
