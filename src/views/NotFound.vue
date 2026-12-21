<template>
  <div class="site-shell section not-found">
    <p class="eyebrow">404</p>
    <section lang="pt-BR" aria-labelledby="not-found-pt">
      <h1 id="not-found-pt">Página não encontrada</h1>
      <p>Esta página não existe. Volte ao início ou explore os projetos.</p>
      <div class="not-found-links">
        <RouterLink referrerpolicy="no-referrer" class="button" to="/">Voltar ao início</RouterLink>
        <RouterLink referrerpolicy="no-referrer" class="button button-outline" to="/#projects">Ver projetos</RouterLink>
      </div>
    </section>
    <section lang="en" aria-labelledby="not-found-en">
      <h2 id="not-found-en">Page not found</h2>
      <p>This page does not exist. Go back to the home page or explore the projects.</p>
      <div class="not-found-links">
        <RouterLink referrerpolicy="no-referrer" class="button" to="/">Back to home</RouterLink>
        <RouterLink referrerpolicy="no-referrer" class="button button-outline" to="/#projects">View projects</RouterLink>
      </div>
    </section>
  </div>
</template>
