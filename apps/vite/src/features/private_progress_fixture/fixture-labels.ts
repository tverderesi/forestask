const en = {
  assignments: "Private assignments", complete: "Complete", empty: "No assignments",
  expire: "Expire session", expired: "Session expired. Reconnect to continue.",
  grove: "Private grove", groveEmpty: "Complete an assignment to earn a tree.",
  groveInstructions: "Choose a tree, then choose a plot to move or swap it. Escape cancels.",
  grovePlot: (plot: number, tree?: number) => `Plot ${plot}, ${tree === undefined ? "empty" : `tree ${tree}`}`,
  heading: "Private progress rehearsal",
  language: "Language", loading: "Loading assignments…", reconnect: "Reconnect",
  refresh: "Refresh", reopen: "Reopen", saving: "Saving…", stale: "Progress changed elsewhere. Refresh before trying again.",
  studentA: "Connect fictional student A", studentB: "Connect fictional student B", trees: "Trees",
  unavailable: "Progress is unavailable. Refresh to check what was saved.", xp: "XP",
};

export type FixtureLabels = typeof en;
export const fixtureLabels = {
  en,
  "pt-BR": {
    assignments: "Tarefas privadas", complete: "Concluir", empty: "Nenhuma tarefa",
    expire: "Expirar sessão", expired: "Sessão expirada. Reconecte para continuar.",
    grove: "Bosque privado", groveEmpty: "Conclua uma tarefa para ganhar uma árvore.",
    groveInstructions: "Escolha uma árvore e depois um espaço para movê-la ou trocar de lugar. Esc cancela.",
    grovePlot: (plot: number, tree?: number) => `Espaço ${plot}, ${tree === undefined ? "vazio" : `árvore ${tree}`}`,
    heading: "Teste de progresso privado",
    language: "Idioma", loading: "Carregando tarefas…", reconnect: "Reconectar",
    refresh: "Atualizar", reopen: "Reabrir", saving: "Salvando…", stale: "O progresso mudou em outro local. Atualize antes de tentar novamente.",
    studentA: "Conectar estudante fictício A", studentB: "Conectar estudante fictício B", trees: "Árvores",
    unavailable: "Progresso indisponível. Atualize para verificar o que foi salvo.", xp: "XP",
  },
  es: {
    assignments: "Tareas privadas", complete: "Completar", empty: "No hay tareas",
    expire: "Expirar sesión", expired: "La sesión expiró. Vuelve a conectarte para continuar.",
    grove: "Bosque privado", groveEmpty: "Completa una tarea para ganar un árbol.",
    groveInstructions: "Elige un árbol y luego un espacio para moverlo o intercambiarlo. Esc cancela.",
    grovePlot: (plot: number, tree?: number) => `Espacio ${plot}, ${tree === undefined ? "vacío" : `árbol ${tree}`}`,
    heading: "Prueba de progreso privado",
    language: "Idioma", loading: "Cargando tareas…", reconnect: "Volver a conectar",
    refresh: "Actualizar", reopen: "Reabrir", saving: "Guardando…", stale: "El progreso cambió en otro lugar. Actualiza antes de volver a intentarlo.",
    studentA: "Conectar estudiante ficticio A", studentB: "Conectar estudiante ficticio B", trees: "Árboles",
    unavailable: "Progreso no disponible. Actualiza para ver qué se guardó.", xp: "XP",
  },
} satisfies Record<"en" | "pt-BR" | "es", FixtureLabels>;
