import {Group,EditorError} from '../../src/public.js';
import type {Shape} from '../../src/public.js';
/** A shape with its own terminology for creation and attribute feedback. */
export class ProbeGroup extends Group {
  override get kind():string {return 'probe';}
  override creationSummary(parent?:string):string {return `probe created inside ${parent}`;}
  override attributeSummary(key:string,value:string|undefined,restoring:boolean):string {
    return `${restoring ? 'restored' : 'changed'} probe ${key} to ${value ?? 'none'}`;
  }
  override getSerializationAttributes():Readonly<Record<string,string>> {return {...this.getAttributes(),'data-kind':'probe'};}
  override assertChildRemoval(child:Shape):void {if(child.id===this.id+'-part') throw new EditorError('required child cannot be removed');}
  override assertUngroup():void {throw new EditorError('cannot ungroup composite shape: '+this.id);}
  override validate():void {
    if(!this.children.some(child=>child.id===this.id+'-part' && child.type==='rect')) throw new EditorError('incomplete probe');
    super.validate();
  }
  override clone():ProbeGroup {const copy=new ProbeGroup(this.id);this.copyTo(copy);this.children.forEach(child=>copy.append(child.clone()));return copy;}
}
