// O nome do app, num lugar só: a página usa daqui e o app/build.gradle lê esta linha para o Android. Sem aspas nem & no nome.
// "Caixa das Meninas" continua sendo o nome da função de recados, dentro do app.
const NOME_DO_APP = 'Caixa das Meninas';
document.title = NOME_DO_APP; document.querySelector('h1').textContent = NOME_DO_APP;
