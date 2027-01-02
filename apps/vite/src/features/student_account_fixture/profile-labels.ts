const en = {
  open: "My profile", close: "Close profile", heading: "Your private profile", firstName: "First name", lastName: "Last name",
  avatar: "Avatar", sprout: "Sprout", pine: "Pine", oak: "Oak", loading: "Loading profile…", save: "Save profile",
  invalid: "Enter a valid first name.", saving: "Saving profile…", saved: "Profile saved.",
  refreshRequired: "The profile may have changed. Reload the saved profile before editing again.", reload: "Reload profile",
};
export const profileLabels = {
  en,
  "pt-BR": {
    open: "Meu perfil", close: "Fechar perfil", heading: "Seu perfil privado", firstName: "Nome", lastName: "Sobrenome",
    avatar: "Avatar", sprout: "Broto", pine: "Pinheiro", oak: "Carvalho", loading: "Carregando perfil…", save: "Salvar perfil",
    invalid: "Informe um nome válido.", saving: "Salvando perfil…", saved: "Perfil salvo.",
    refreshRequired: "O perfil pode ter mudado. Recarregue o perfil salvo antes de editar novamente.", reload: "Recarregar perfil",
  },
  es: {
    open: "Mi perfil", close: "Cerrar perfil", heading: "Tu perfil privado", firstName: "Nombre", lastName: "Apellido",
    avatar: "Avatar", sprout: "Brote", pine: "Pino", oak: "Roble", loading: "Cargando perfil…", save: "Guardar perfil",
    invalid: "Introduce un nombre válido.", saving: "Guardando perfil…", saved: "Perfil guardado.",
    refreshRequired: "El perfil puede haber cambiado. Recarga el perfil guardado antes de editarlo de nuevo.", reload: "Recargar perfil",
  },
} satisfies Record<"en" | "pt-BR" | "es", typeof en>;
