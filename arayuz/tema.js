// Tema sayfa çizilmeden önce ayarlansın (göz kırpmasın). Varsayılan: karanlık.
document.documentElement.dataset.tema = localStorage.getItem("tema") || "karanlik";
