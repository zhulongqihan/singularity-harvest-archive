import {loadArt,$} from './ui.mjs';
import {App} from './app.mjs';
import {Night} from './night.mjs';
import {Morning} from './morning.mjs';
import {Ending} from './ending.mjs';

loadArt().then(()=>{
 const app=new App();
 app.attach({crossing:new Night(app),morning:new Morning(app),ending:new Ending(app)});
}).catch(()=>{
 $('stage').innerHTML='<p style="padding:10vh 8vw">画面没有载入。请重新打开完整的《末班渡》离线文件。</p>';
});
