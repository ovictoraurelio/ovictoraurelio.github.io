export default {
  skip: 'Pular para o conteúdo',
  nav: {
    label: 'Navegação principal',
    about: 'Sobre',
    work: 'Atuação',
    history: 'Trajetória',
    projects: 'Projetos',
    contact: 'Vamos conversar',
    language: 'Switch to English',
    open: 'Abrir menu',
    close: 'Fechar menu'
  },
  hero: {
    eyebrow: 'ESTRATÉGIA, TECNOLOGIA & PESSOAS',
    title: 'Entre pessoas,',
    emphasis: 'ideias e tecnologia.',
    description:
      'Sou Victor, Chief of AI no Extreme Group e cofundador da Beyond Co. Conecto pessoas, estratégia e inteligência artificial para construir produtos que resolvem problemas reais.',
    explore: 'Conheça minha atuação',
    find: 'Também por aqui',
    portraitNote: 'INTELIGÊNCIA ARTIFICIAL, PRODUTOS & PESSOAS',
    certification: 'Arquiteto de nuvem certificado',
    experience: 'anos construindo\nsoluções digitais',
    leading: 'PARTE DA MINHA TRAJETÓRIA'
  },
  about: {
    title: 'Construir produtos.',
    emphasis: 'Desenvolver pessoas.',
    lead: 'Liderar tecnologia também é formar pessoas, criar cultura e dar direção a ideias que podem transformar a sociedade.',
    description:
      'Na Beyond Co., estruturei a formação dos primeiros profissionais, o RH, a cultura e a arquitetura das soluções. Liderei mais de 60 pessoas como CTO e COO. Hoje, levo essa experiência à estratégia de inteligência artificial do Extreme Group.',
    more: 'Um pouco mais sobre mim',
    tagStrategy: 'Estratégia de inteligência artificial',
    tagPeople: 'Liderança de pessoas',
    tagTechnology: 'Engenharia de software'
  },
  work: {
    title: 'Ideias que viram realidade.',
    intro:
      'Hoje, à frente da estratégia de IA no Extreme Group. Uma trajetória que conecta liderança, produtos e impacto.',
    beyond: {
      role: 'Cofundador · liderança técnica e de pessoas',
      description:
        'Construção de produtos, arquitetura de soluções, formação de profissionais e uma cultura de desenvolvimento do time.',
      category: 'SOFTWARE & INOVAÇÃO'
    },
    legis: {
      role: 'Desenvolvimento inicial · estratégia e apoio',
      description:
        'Um dos desenvolvedores iniciais do produto que evoluiu para um ERP jurídico. Hoje, contribuo com estratégia e apoio ao time.',
      category: 'INTELIGÊNCIA JURÍDICA'
    },
    absens: {
      role: 'Desenvolvimento · automação e IA',
      description:
        'Construí a automação e o modelo preditivo da solução validada com a Prefeitura do Recife para reduzir o absenteísmo na saúde.',
      category: 'IA & SAÚDE'
    },
    currentTitle: 'Extreme Group',
    currentRole: 'Chief of AI · desde dezembro de 2025',
    currentDescription:
      'Lidero a estratégia de inteligência artificial do grupo, unindo a experiência técnica e a formação de pessoas que construí na Beyond Co.',
    impact: 'Absens · resultados do piloto',
    metrics: [
      { value: '43 mil+', label: 'horários de atendimento preservados' },
      { value: '4 dias', label: 'a menos no tempo médio de espera' },
      { value: '96%', label: 'de acurácia do modelo preditivo' }
    ]
  },
  history: {
    title: 'Uma jornada de construção.',
    intro:
      'Do primeiro código à liderança de empresas. Cada etapa trouxe uma nova forma de olhar para os problemas.',
    since: 'DESDE 2012',
    more: 'Ver trajetória completa',
    less: 'Mostrar menos',
    entries: [
      { date: 'Dez. 2025 — presente', role: 'Chief of AI' },
      { date: '2018 — presente', role: 'COO & Cofundador' },
      { date: '2017 — 2018', role: 'Desenvolvedor web full stack' },
      { date: '2017', role: 'Desenvolvedor web full stack' },
      { date: '2023 — presente', role: 'Estudante de Sistemas da Informação' },
      {
        date: '2017',
        role: 'Monitor de Introdução à Programação e Sistemas Digitais'
      },
      { date: '2016 — 2018', role: 'Estudante de Engenharia da Computação' },
      { date: '2015 — 2018', role: 'Desenvolvedor web e Android' },
      {
        date: '2013 — 2015',
        role: 'Fundador & CTO — apps com +4 milhões de downloads'
      },
      { date: '2014', role: 'Monitor de Algoritmos e Estruturas de Dados' },
      { date: '2013 — 2015', role: 'Colaborador' },
      { date: '2013', role: 'Desenvolvedor web' },
      { date: '2012 — 2016', role: 'Curso técnico integrado em Informática' }
    ]
  },
  projects: {
    title: 'Produtos, experimentos e impacto.',
    intro:
      'Do Absens aos primeiros aplicativos da Septo Mobile: projetos que conectam minha trajetória aos problemas que ajudei a resolver.',
    archive: 'PROJETO DA TRAJETÓRIA',
    open: 'Explorar projeto',
    details: 'Detalhes do projeto',
    copyLink: 'Copiar link do projeto',
    linkCopied: 'Link copiado.',
    copyFailed: 'Não foi possível copiar. Selecione o link abaixo e copie manualmente.',
    manualLink: 'Link do projeto para cópia manual',
    copySearchLink: 'Copiar link da busca',
    manualSearchLink: 'Link da busca para cópia manual',
    search: 'Buscar projetos',
    searchHint: 'Busque por nome, tema ou tecnologia nos onze projetos.',
    clearSearch: 'Limpar busca',
    results: ({ named, plural }) =>
      plural([
        'Nenhum projeto encontrado.',
        `${named('count')} projeto encontrado.`,
        `${named('count')} projetos encontrados.`
      ]),
    emptySearch: 'Tente outro termo ou limpe a busca.',
    more: 'Ver todos os projetos',
    less: 'Mostrar seleção'
  },
  skills: {
    eyebrow: '05 / REPERTÓRIO',
    title: 'Da visão à implementação.',
    intro: 'Experiência para pensar o todo e construir cada parte.',
    leadership: 'Estratégia & liderança',
    leadershipDescription: 'Conectar pessoas, prioridades e execução.',
    cloud: 'Arquitetura de nuvem',
    cloudDescription: 'Soluções escaláveis, seguras e eficientes.',
    engineering: 'Engenharia de software',
    engineeringDescription: 'Do produto à infraestrutura que o sustenta.',
    automation: 'IA & automação',
    automationDescription: 'Menos tarefas repetitivas. Mais espaço para criar.',
    more: 'Ver repertório completo',
    less: 'Recolher repertório',
    cLanguage: 'Linguagem C',
    groups: {
      'Project Management': 'Gestão de projetos',
      'Automation and NCLC': 'Automação e no code / low code',
      'Cloud Service': 'Serviços de nuvem',
      Language: 'Linguagens',
      Framework: 'Frameworks',
      Database: 'Bancos de dados'
    }
  },
  closing: {
    eyebrow: 'O PRÓXIMO PASSO',
    title: 'Boas ideias começam',
    emphasis: 'com uma conversa.',
    description:
      'Tem um desafio, uma ideia ou uma oportunidade? Vamos conectar os pontos.'
  },
  footer: {
    note: 'Estratégia, pessoas e tecnologia.',
    social: 'Redes sociais'
  },
  cookies: {
    note: 'Usamos cookies para lembrar suas preferências. Consulte nossa política de privacidade para conhecer o uso de dados.',
    dismiss: 'Fechar aviso de cookies'
  },
  contact: {
    eyebrow: 'VAMOS CONVERSAR',
    title: 'Qual é o próximo desafio?',
    description:
      'Conte um pouco sobre sua ideia, projeto ou oportunidade. Vou gostar de conhecer.',
    unavailable: 'O formulário ainda não está disponível. Escreva para',
    direct: 'Prefere um contato direto?',
    meeting: 'Uma conversa com horário marcado',
    meetingDescription: 'Escolha um horário na minha agenda.',
    privacy: 'Seus dados serão usados para responder à sua mensagem.',
    hint: 'Todos os campos são obrigatórios.',
    validation: {
      nameRequired: 'Informe seu nome.',
      nameTooLong: 'Use um nome com até 120 caracteres.',
      phoneRequired: 'Informe seu telefone.',
      phoneTooLong: 'Use um telefone com até 40 caracteres.',
      emailRequired: 'Informe seu email.',
      emailInvalid: 'Informe um email válido.',
      emailTooLong: 'Use um email com até 120 caracteres.',
      messageRequired: 'Escreva sua mensagem.',
      messageTooLong: 'Use uma mensagem com até 2.000 caracteres.'
    }
  },
  calendar: {
    eyebrow: 'TEMPO PARA UMA BOA CONVERSA',
    title: 'Vamos conectar os pontos.',
    description:
      'Escolha a duração da reunião e depois um horário que funcione para você.',
    short: '30 minutos',
    long: '1 hora',
    shortDescription: 'Uma primeira conversa, uma ideia ou um alinhamento.',
    longDescription: 'Mais tempo para explorar um projeto ou um desafio.',
    select: 'Escolha a duração',
    loading: 'Carregando horários disponíveis…',
    unavailable:
      'A agenda não carregou por aqui. Você pode abrir o agendamento diretamente.',
    open: 'Abrir agenda',
    change: 'Trocar duração',
    note: 'Horários exibidos no seu fuso local.',
    alternative: 'Prefere enviar uma mensagem?',
    step: 'DURAÇÃO DA REUNIÃO'
  }
}
