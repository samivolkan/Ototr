import {D,S,save} from '../core/store.js';
import {operatingContext,scopedTasks} from './operations-context.mjs';
export function currentOperations(){
 const preference=S.views.operating?.[D().me]||{};
 const context=operatingContext(D(),D().me,preference.profile);
 return {...context,profile:context.role,period:preference.period||'all',scope:preference.scope||(new URLSearchParams(location.search).has('demo')?context.scope:'mine')};
}
export const operationTasks=()=>scopedTasks(D(),D().me,currentOperations());
export function setOperations(values){
 S.views.operating ||= {};S.views.operating[D().me] ||= {};
 Object.assign(S.views.operating[D().me],values);save();
}
