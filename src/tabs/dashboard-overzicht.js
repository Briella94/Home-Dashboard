function home(){
 setExtra('')
 isHome=true;saveCurrentView();syncCalendar();overview.className='on';agenda.className=''
 dinner.innerHTML=''
 head.innerHTML=''
 board.className=''
 const holidays=highlights(0,false,true,true)
 const place=weatherPlace()
 const forecast=place?'<div class="todayForecast"><div class="weatherGroup">'+
  '<button type="button" id="dayWeather" aria-expanded="false" onclick="togglePlaces(this)">'+locationPicker(place)+'</button>'+
  '<div class="weatherTodayRow"><span class="dailyRange">Weer ophalen…</span>'+
  '<details class="weekWeather" ontoggle="toggleWeekWeather(this)"'+(weekWeatherOpen?' open':'')+'><summary aria-label="Weer komende 7 dagen">7 dagen</summary><div id="weekWeatherDays" aria-live="polite">Weer ophalen…</div></details><div id="hourlyRain" aria-live="polite"'+(hourlyRainOpen?'':' hidden')+'>Neerslag ophalen…</div>'+
  '</div></div></div>':'<button class="border" onclick="editNames();weatherPanel.open=true;weatherQuery.focus()">Kies een weerlocatie</button>'
 board.innerHTML='<section class="home todayHome"><div class="todayTop"><div class="homeClockGroup"><div class="homeClock"><time id="homeTime"></time><div class="homeDate">'+fmt(0,{weekday:'long',day:'numeric',month:'long'})+'</div><div id="homeAwayTime" hidden></div></div>'+holidays+'</div><div id="homeExport" class="homeExport" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h12l3 9H1l3-9Zm6 0v9m-7.5-4.5h15M10 19v3m-4 0h8M20 11V2m-3 3 3-3 3 3"/></svg><span></span></div>'+forecast+'</div><div class="homeBrief"><div class="homeMain"><div id="homeSchedule"></div><div id="homeTomorrow" hidden></div></div><div class="homeSide"><div id="weatherAlerts" aria-live="polite"></div>'+homeDinner()+'<div id="liveRadio" role="region" aria-label="Radio"></div>'+(driveWeekday(date(0))?'<div id="driveSlot"></div>':'')+'</div></div></section>'
 board.querySelector('.homeClockGroup').lastHolidays=holidays
 placeSizer?.disconnect()
 const placeBox=board.querySelector('.forecastPlace')
 if(placeBox){fitPlace();placeSizer?.observe(placeBox)}
 radioWidget();mountDrives();updateToday(new Date());renderWeather();refreshEnergyCard();window.dashboardAlerts?.()
}
