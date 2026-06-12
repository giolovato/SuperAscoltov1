const aggettivi = ["Silenzioso", "Gentile", "Calmo", "Curioso", "Saggio", "Coraggioso", "Sereno", "Sognatore"];
const sostantiviSfogo = ["Viandante", "Anima", "Nuvola", "Pensatore", "Oceano", "Sguardo", "Fiume"];
const sostantiviAscolto = ["Custode", "Rifugio", "Faro", "Ascoltatore", "Porto", "Abbraccio", "Scudo"];

export function generaUsernameAnonimo(ruolo: "sfogo" | "ascolto"): string {
  const listaSostantivi = ruolo === "sfogo" ? sostantiviSfogo : sostantiviAscolto;
  
  const sostantivo = listaSostantivi[Math.floor(Math.random() * listaSostantivi.length)];
  const aggettivo = aggettivi[Math.floor(Math.random() * aggettivi.length)];
  const numeroCasuale = Math.floor(Math.random() * 900) + 100; // Numero a 3 cifre (100-999)

  return `${sostantivo}${aggettivo}${numeroCasuale}`;
}