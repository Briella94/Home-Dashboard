const firstSetupKey='thuis.firstSetup.v1'

function maybeOfferFirstSetup(previousView){
 if(previousView||config||outlookConnection||busy()||new URL(location.href).searchParams.has('update'))return
 try{
  if([firstSetupKey,namesKey,addressKey,bookKey].some(key=>localStorage.getItem(key)))return
 }catch{return}
 firstSetupDialog.showModal()
}

function updateFirstSetup(form){
 const google=form.elements.provider.value==='google'
 firstSetupLayout.hidden=!google
 form.elements.layout.disabled=!google
}

function dismissFirstSetup(){
 try{localStorage.setItem(firstSetupKey,'1')}catch{}
 if(firstSetupDialog.open)firstSetupDialog.close()
}

function continueFirstSetup(event){
 event.preventDefault()
 const fields=event.currentTarget.elements
 if(fields.provider.value==='outlook'){
  dismissFirstSetup()
  editNames()
  outlookPanel.open=true
  outlookConnect.focus()
  return
 }
 if(!updateAgendaLayout({mode:fields.layout.value==='calendars'?'calendars':'tags'})){
  firstSetupStatus.textContent='Opslaan mislukt. Probeer opnieuw.'
  return
 }
 dismissFirstSetup()
 openGoogleConnectionSettings()
}
