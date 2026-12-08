import ui from './ui-pt'

const firstDayWorkingAsDev = new Date(2012, 3, 1)
const yearsFromFirstDayToNow =
  new Date().getFullYear() - firstDayWorkingAsDev.getFullYear()

export default {
  ui,
  language: 'idioma',
  back: 'Voltar para Início',
  calendar: {
    pageTitle: () => 'Agenda | Victor Aurélio'
  },
  contact: {
    pageTitle: () => 'Contato | Victor Aurélio',
    title: 'Entre em Contato',
    form: {
      name: 'Nome',
      namePlaceholder: 'Digite seu nome',
      phone: 'Telefone',
      phonePlaceholder: 'Digite seu número de telefone',
      email: 'Email',
      emailPlaceholder: 'Digite seu endereço de email',
      message: 'Mensagem',
      messagePlaceholder: 'Digite sua mensagem aqui...',
      submit: 'Enviar Mensagem',
      sending: 'Enviando...',
      successMessage:
        'Sua mensagem foi enviada com sucesso! Entrarei em contato em breve.',
      errorMessage:
        'Ocorreu um erro ao enviar sua mensagem. Por favor, tente novamente mais tarde.'
    }
  },
  footer: {
    about: {
      title: 'Sobre',
      description:
        'Sou Chief of AI no Extreme Group, cofundador da Beyond Co. e ajudei a construir o Legis e o Absens — soluções em software, inteligência artificial e inteligência jurídica.'
    },
    links: {
      title: 'Links Rápidos',
      home: 'Início',
      calendar: 'Agendar Reunião',
      contact: 'Contato'
    },
    contact: {
      title: 'Contato'
    },
    rights: 'Todos os direitos reservados.',
    terms: 'Termos de Serviço',
    privacy: 'Política de Privacidade'
  },
  cookies: {
    title: 'Consentimento de Cookies',
    message:
      'Este site usa cookies para garantir que você obtenha a melhor experiência em nosso site.',
    accept: 'Aceitar',
    learnMore: 'Saiba mais',
    settings: 'Configurações de Cookies'
  },
  terms: {
    pageTitle: () => 'Termos de Serviço | Victor Aurélio',
    title: 'Termos de Serviço',
    content:
      'Estes Termos de Serviço regem o uso do site operado por Victor Aurélio. Ao acessar ou usar nosso site, você concorda em estar vinculado a estes Termos. Podemos atualizar estes Termos de tempos em tempos, e seu uso contínuo do site constitui aceitação de quaisquer alterações.',
    back: 'Voltar para Início',
    sections: {
      use: {
        title: 'Uso Aceitável',
        content:
          'Você concorda em usar este site apenas para fins legais e de uma maneira que não infrinja os direitos de outros ou restrinja seu uso do site. Usos proibidos incluem qualquer atividade ilegal, distribuição de código malicioso ou tentativa de obter acesso não autorizado a sistemas ou dados.'
      },
      content: {
        title: 'Propriedade Intelectual',
        content:
          'Todo o conteúdo neste site, incluindo texto, gráficos, logotipos e software, é propriedade de Victor Aurélio e está protegido por direitos autorais e outras leis de propriedade intelectual. Você não pode reproduzir, distribuir ou criar trabalhos derivados sem permissão explícita.'
      },
      liability: {
        title: 'Limitação de Responsabilidade',
        content:
          'O site é fornecido "como está". Victor Aurélio não oferece garantias, expressas ou implícitas, e não será responsável por quaisquer danos, incluindo, mas não se limitando a, danos diretos, indiretos, incidentais ou consequentes decorrentes do uso do site.'
      },
      changes: {
        title: 'Alterações nos Termos',
        content:
          'Victor Aurélio reserva-se o direito de modificar estes Termos a qualquer momento. As alterações entrarão em vigor imediatamente após a publicação no site. Seu uso contínuo do site após quaisquer alterações indica sua aceitação dos Termos modificados.'
      }
    }
  },
  privacy: {
    pageTitle: () => 'Política de Privacidade | Victor Aurélio',
    title: 'Política de Privacidade',
    content:
      'Esta Política de Privacidade descreve como coletamos, usamos e compartilhamos informações quando você usa nosso site. Coletamos informações para fornecer, melhorar e desenvolver nossos serviços. Usamos cookies para melhorar sua experiência e analisar o tráfego do site. Você pode gerenciar suas preferências de cookies através das configurações do seu navegador.',
    back: 'Voltar para Início',
    sections: {
      collection: {
        title: 'Coleta de Informações',
        content:
          'Coletamos informações que você fornece diretamente a nós, como quando você nos contata ou preenche formulários em nosso site. Também podemos coletar automaticamente certas informações sobre seu dispositivo, incluindo endereço IP, tipo de navegador e sistema operacional.'
      },
      cookies: {
        title: 'Uso de Cookies',
        content:
          'Cookies são pequenos arquivos armazenados em seu dispositivo que nos ajudam a melhorar a funcionalidade do site e a experiência do usuário. Usamos cookies para lembrar suas preferências, analisar o tráfego do site e personalizar conteúdo. Você pode controlar os cookies através das configurações do seu navegador.'
      },
      thirdParty: {
        title: 'Serviços de Terceiros',
        content:
          'Nosso site pode usar serviços de terceiros, como provedores de análise, que podem coletar informações sobre seu uso do site. Esses terceiros têm suas próprias políticas de privacidade que abordam como eles usam essas informações.'
      },
      rights: {
        title: 'Seus Direitos',
        content:
          'Você tem o direito de acessar, corrigir ou excluir suas informações pessoais que mantemos. Se você tiver alguma dúvida sobre como lidamos com seus dados ou gostaria de exercer esses direitos, entre em contato conosco.'
      }
    }
  },
  infos: {
    title: 'Chief of AI no Extreme Group',
    subtitle: `${yearsFromFirstDayToNow} anos de experiência em soluções digitais`,
    location: 'Recife, Brasil',
    description: `Sou Chief of AI no Extreme Group desde dezembro de 2025, onde lidero a estratégia de inteligência artificial do grupo. Essa posição é fruto direto da trajetória que construí como cofundador da Beyond Co., onde estruturei a formação dos primeiros profissionais, a área de RH, o programa de cultura e a estratégia de desenvolvimento individual do time — e, ao mesmo tempo, fui o principal responsável pelas definições técnicas e arquiteturais das soluções que a empresa constrói. Cheguei a liderar mais de 60 pessoas como CTO e COO.<br><br>A Beyond nasceu para construir produtos, não projetos de software house: o Legis (hoje um ERP jurídico) e o Absens nasceram dessa filosofia. Fui um dos desenvolvedores iniciais do Legis antes de migrar para um papel de estratégia e apoio ao time atual.<br><br>No Absens, fui por um tempo o único desenvolvedor, construindo toda a automação e a camada de inteligência artificial — até validarmos a solução com a Prefeitura do Recife: preservamos mais de 43 mil horários de atendimento, reduzimos em 4 dias o tempo médio de espera, com um modelo preditivo de 96% de acurácia. O projeto venceu o 1º Ciclo de Inovação Aberta do Recife (entre +60 soluções) e ficou em 2º lugar no Connected Smart Cities 2025.<br><br>Sou também Arquiteto de Nuvem Certificado pelo Google, e minha paixão por tecnologia começou aos 14 anos.`
  },
  scheduleMeeting: 'Agendar uma reunião',
  openSite: 'Ver site',
  actions: {
    open: 'abrir'
  },
  life: {
    sectionTitle: 'Em minha vida',
    leadershipLabel: 'Liderança executiva',
    trajectoryLabel: 'Trajetória e formação'
  },
  skills: {
    sectionTitle: 'Habilidades e expertises',
    subtitle:
      'Algumas das ferramentas que possuo experiência em termos de Engenharia de Software'
  },
  projects: {
    sectionTitle: 'Projetos da minha trajetória',
    showMore: 'Ver mais',
    showLess: 'Ver menos',
    items: [
      {},
      {
        title: 'Absens — combate ao absenteísmo na saúde pública',
        url: 'https://absens.com.br',
        subtitle:
          'Produto de IA feito para a Prefeitura do Recife: venceu o 1º Ciclo de Inovação Aberta e preservou mais de 43 mil horários de atendimento na rede pública de saúde.',
        date: '2021',
        content:
          '<p>O Absens nasceu do 1º Ciclo de Inovação Aberta da Prefeitura do Recife (Emprel + Secretaria Municipal de Saúde), em novembro de 2021, para reduzir o absenteísmo em consultas e exames da rede pública de saúde. Fui o único desenvolvedor da solução por um período, construindo toda a camada de automação (lembretes e reagendamento via WhatsApp) e o modelo de inteligência artificial que calcula a probabilidade de comparecimento de cada paciente.</p><p>Na fase piloto, a solução preservou mais de 43 mil horários de atendimento e reduziu em 4 dias, em média, o tempo de espera dos pacientes, com um modelo preditivo de 96% de acurácia. O projeto venceu o 1º Ciclo de Inovação Aberta do Recife (entre mais de 60 soluções inscritas) e, mais recentemente, ficou em 2º lugar na categoria Soluções do Poder Público do Connected Smart Cities 2025.</p>'
      },
      {
        title: 'Nutrição Total',
        url: 'http://septomobile.com.br/nutricaototal/',
        subtitle:
          'Um dos apps que criei como fundador e CTO da Septo Mobile — startup cujos apps somaram mais de 4 milhões de downloads.',
        img: 'nutricaototal.png',
        date: '',
        content:
          '<p><strong>Fui fundador e CTO da Septo Mobile</strong>, startup onde criei diversos aplicativos que, somados, ultrapassaram 4 milhões de downloads.</p><p>Nutrição Total é um sistema que visa facilitar a vida do discente e do setor de nutrição facilitando o agendamento diário nas refeições via web e mobile. Permite também a agilização na fila, Interação do discente no processo de escolha do cardápio por meio de feedbacks e de um sistema de coleta de dados que permite que o setor nutritivo saiba diretamente do discente suas preferências seus gostos e o que não é bem aceito, diminuindo assim o desperdício de alimentos.</p>'
      },
      {
        title: 'Energia Consumida',
        url: 'http://victoraurelio.com/demonstracao/energiaconsumida',
        subtitle:
          'Projeto construído como trabalho de mestrado do Professor Mestrando Gregor Gama de Carvalho',
        img: 'energiaconsumida.png',
        date: '',
        content:
          '<p>A Medição do Consumo de Energia Elétrica é realizada mensalmente, afim de realizar a tarifação de cada consumidor. Um Sistema Online específico permite ao usuário acompanhar o comportamento da construção da conta de energia, possibilitando a identificação de quais os horários no dia e semana, em que o consumo elétrico é maior ou menor.</p><p>Atualmente existem Medidores Eletrônicos que permitem monitorar, armazenar e controlar os dados de consumo. Nesse trabalho, os dados são coletados e transmitidos por um Microcontrolador. Ele está instalado no principal quadro elétrico que energiza o estabelecimento ou residência, sendo conectados 03 sensores específicos aos principais cabos de alimentação elétrica, coletando em tempo real, os valores de corrente elétrica que passam por esses cabos.</p><p>A inovação deste trabalho é o desenvolvimento de uma Rede Neural Artificial, no Software MATLAB O algoritmo é capaz de prever o consumo mensal de energia, desde que seja informado apenas os 03 valores de corrente elétrica que energizam o estabelecimento. A Rede Neural Artificial é utilizada para a modelagem de problemas não lineares, onde equações não conseguem descrever o comportamento do sistema estudado.</p>'
      },
      {
        title: 'Indica filme',
        url: 'http://filme.thik.co',
        subtitle:
          'Um web site que te recomenda um filme novo a cada clique do mouse',
        img: 'filme.png',
        date: '',
        content:
          'Um web site que te recomenda um filme novo a cada clique do mouse.'
      },
      {
        title: '+Sangue',
        url: 'https://play.google.com/store/apps/details?id=maissangue.ifal.edu.br',
        subtitle:
          'Aplicativo que possibilita agendar doações nos Hemocentros de Alagoas (Hemoal em Maceió e Hemoar Arapiraca)',
        img: 'maissangue.png',
        date: '',
        content:
          'Aplicativo android desenvolvido em linguagem nativa (java) com web service ruby on rails, disponível na Google Play. Através do aplicativo o cidadão pode ser notificado de novas campanhas, campanhas de baixa no estoque de sangue e compartilhar nas mídias sociais. Equipe: Nywton, Ernande e Victor.'
      },
      {
        title: 'Neural Network JS',
        url: 'https://github.com/ovictoraurelio/neuralnetworkjs',
        subtitle:
          'Projeto contruído para simular o método FeedForward de uma rede neural artificial em javascript.',
        img: 'github.png',
        date: '',
        content:
          'Este projeto é open-source e livre atualmente esta disponível no github.'
      },
      {
        title: 'Ouvido Absoluto',
        url: 'https://play.google.com/store/apps/details?id=br.com.septo.ouvidoabsoluto',
        subtitle:
          'Jogo de música voltado para os amantes da música, iniciantes e profissionais.',
        img: 'ouvidoabsoluto.png',
        date: '',
        content:
          'Aplicativo android desenvolvido em html/css com javascript utilizando os frameworks: Bootstrap e Cordova.'
      },
      {
        title: 'Boutique App',
        url: 'http://victoraurelio.com/boutique',
        subtitle:
          'Projeto construido para ajudar a compartilhar e organizar objetos pessoais',
        img: 'boutique.png',
        date: '',
        content:
          '<p>Em breve mais informações estarão disponíveis sobre este projeto, atualmente ele está aguardando definições quanto ao seu modelo.</p>'
      },
      {
        title: 'Boletim Ifal - Paralelo',
        url: 'http://victoraurelio.com/boletim',
        subtitle:
          'Versão não oficial do boletim do IFAL, para melhor visualizar as informações do mesmo',
        img: 'boletim.png',
        date: '',
        content:
          '<p>Website paralelo para visualizar as notas do boletim do IFAL, em breve serão implementados recursos que irão fazer você jamais querer usar o antigo website.</p>'
      },
      {
        title: 'ApiObject',
        url: 'https://github.com/ovictoraurelio/apiObject',
        subtitle:
          'Um miniframework javascript para facilitar o trabalho com objetos javascript, json e ajax',
        img: 'github.png',
        date: '',
        content:
          'Este projeto é open-source e livre atualmente esta disponível no github.'
      },
      {
        title: 'Encontrar CEP',
        url: 'http://victoraurelio.com/cep',
        subtitle:
          'Este projeto é útil para encontrar um CEP usando geolocalização.',
        img: 'github.png',
        date: '',
        content:
          'Este projeto é open-source e livre atualmente esta disponível no github. <br> Abrir projeto no Github: <a href="https://github.com/ovictoraurelio/my-postal-code">https://github.com/ovictoraurelio/my-postal-code</a>'
      }
    ]
  }
}
