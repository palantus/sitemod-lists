const elementName = 'lists-page'

import api from "../system/api.mjs"
import "../components/action-bar.mjs"
import "../components/action-bar-item.mjs"
import "../components/field-ref.mjs"
import "../components/field.mjs"
import {on, off} from "../system/events.mjs"
import {apiURL, goto, stylesheets} from "../system/core.mjs"
import "../components/data/list.mjs"
import { promptDialog, confirmDialog, showDialog } from "../../components/dialog.mjs"

const template = document.createElement('template');
template.innerHTML = `
  <style>
    #container{
        position: relative;
    }
    data-list-component{
      display: block;
      min-width: 0;
      margin: 0;
    }
    #lists{
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr));
      gap: 14px;
      padding: 14px;
    }
    #filters{margin-top: 5px;}
    #filters{display:flex;align-items:center;justify-content:space-between;gap:16px;}
    #filters label{user-select:none;flex:1;width:auto;}
    #filters label:after{content:none;}
    #filters input{order:2;flex:0 0 auto;margin:0;}
    div.lists-container{display: none; margin-top: 20px;}
    div.lists-container h2{margin-bottom: 0px; margin-left: 14px;}
    #sublists,#archive{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:14px;padding:14px}
    #graveyard{display: none;}
  </style>  

  <action-bar>
      <action-bar-item id="new-btn">New list</action-bar-item>
      <action-bar-item id="refresh-btn">Refresh</action-bar-item>
      <action-bar-item id="goto-views-btn">Table view</action-bar-item>
      <action-bar-item id="export-btn">Export</action-bar-item>
      <action-bar-item id="import-btn">Import</action-bar-item>
      <action-bar-item id="options-btn">Options</action-bar-item>
  </action-bar>

  <div id="container">
    <div id="lists">
    </div>

    <div id="sublists-container" class="lists-container">
      <h2>Sub lists:</h2>
      <div id="sublists">
      </div>
    </div>

    <div id="archive-container" class="lists-container">
      <h2>Archive:</h2>
      <div id="archive">
      </div>
    </div>

    <div id="graveyard"></div>
  </div>
  
  <dialog-component title="Import lists" id="import-dialog">
    <select id="import-type">
      <option value="json" selected>JSON file</option>
      <option value="legacy">Legacy lists (lists.ahkpro.dk)</option>
    </select>

    <div id="fields-legacy" class="hidden">
      <p>This will import lists from lists.ahkpro.dk</p>
      <field-component label="Bucket id"><input id="import-bucket"></input></field-component>
    </div>
    <div id="fields-json">
      <p>Paste a JSON backup into the following text field. This will import all lists in that file as new lists.</p>
      <textarea id="import-json"></textarea>
    </div>
  </dialog-component>
  <dialog-component title="Options" id="options-dialog">
    <div id="filters">
      <input type="checkbox" id="show-all"></input>
      <label for="show-all">Show all lists, including sublists and archived</label>
    </div>
  </dialog-component>
`;

class Element extends HTMLElement {
  constructor() {
    super();

    this.attachShadow({ mode: 'open' })
        .adoptedStyleSheets = [stylesheets.global];
    this.shadowRoot.appendChild(template.content.cloneNode(true));

    this.refreshData = this.refreshData.bind(this);
    this.newList = this.newList.bind(this);
    this.export = this.export.bind(this)
    this.import = this.import.bind(this)
    
    this.shadowRoot.getElementById("new-btn").addEventListener("click", this.newList)
    this.shadowRoot.getElementById("refresh-btn").addEventListener("click", e => this.refreshData(e, true))
    this.shadowRoot.getElementById("export-btn").addEventListener("click", this.export)
    this.shadowRoot.getElementById("import-btn").addEventListener("click", this.import)
    this.showAll = false
    this.shadowRoot.getElementById("options-btn").addEventListener("click", () => {
      showDialog(this.shadowRoot.getElementById("options-dialog"), {
        show: () => { this.shadowRoot.getElementById("show-all").checked = this.showAll },
        values: () => ({ showAll: this.shadowRoot.getElementById("show-all").checked }),
        ok: ({ showAll }) => {
          this.showAll = showAll
          return this.refreshData(null, true)
        }
      })
    })
    this.shadowRoot.getElementById("goto-views-btn").addEventListener("click", () => goto("/listviews"))
    this.shadowRoot.getElementById('import-type').addEventListener("change", () => {
      let type = this.shadowRoot.getElementById("import-type").value
      this.shadowRoot.getElementById("fields-legacy").classList.toggle("hidden", type != "legacy")
      this.shadowRoot.getElementById("fields-json").classList.toggle("hidden", type != "json")
    })
    this.shadowRoot.getElementById("lists").addEventListener("list-deleted", this.refreshData)
    this.shadowRoot.getElementById("lists").addEventListener("list-archived", this.refreshData)
    this.shadowRoot.getElementById("lists").addEventListener("list-added", this.refreshData)
    this.shadowRoot.getElementById("sublists").addEventListener("list-deleted", this.refreshData)
    this.shadowRoot.getElementById("sublists").addEventListener("list-archived", this.refreshData)
    this.shadowRoot.getElementById("sublists").addEventListener("list-added", this.refreshData)
    this.shadowRoot.getElementById("archive").addEventListener("list-deleted", this.refreshData)
    this.shadowRoot.getElementById("archive").addEventListener("list-archived", this.refreshData)
    this.shadowRoot.getElementById("archive").addEventListener("list-added", this.refreshData)
  }

  async refreshData(e, force){
    let showAll = this.showAll
    let lists = await api.get(showAll ? "lists" : "lists/main")
    if(force !== true && JSON.stringify(this.lists) == JSON.stringify(lists)) return;
    this.lists = lists

    if(force === true){
      this.shadowRoot.getElementById("lists").innerHTML = ""
      this.shadowRoot.getElementById("sublists").innerHTML = ""
      this.shadowRoot.getElementById("archive").innerHTML = ""
      this.shadowRoot.getElementById("graveyard").innerHTML = ""
    }

    if((e?.originalTarget || e?.target)?.id != "show-all"){
      let view = this.shadowRoot.getElementById("lists");
      this.setListsInView(view, this.lists.filter(l => !l.subList && !l.archived))
    }

    this.shadowRoot.getElementById("sublists-container").style.display = showAll ? "block" : "none"
    if(showAll){
      let view = this.shadowRoot.getElementById("sublists");
      this.setListsInView(view, this.lists.filter(l => l.subList && !l.archived))
    }

    this.shadowRoot.getElementById("archive-container").style.display = showAll ? "block" : "none"
    if(showAll){
      let view = this.shadowRoot.getElementById("archive");
      this.setListsInView(view, this.lists.filter(l => l.archived))
    }
  }

  async setListsInView(view, lists){
    for(let list of lists){
      let comp = this.shadowRoot.querySelector(`data-list-component[listid="${list.id}"]`)
      if(comp){
        if(comp.parentElement !== view){
          comp.remove();
        }
      } else {
        comp = document.createElement("data-list-component")
        comp.setAttribute("listid", list.id)
      }
      view.appendChild(comp)
    }
    [...view.querySelectorAll("data-list-component")].filter(e => !lists.find(l => l.id == e.getAttribute("listid"))).forEach(e => {
      e.remove()
      this.shadowRoot.getElementById("graveyard").appendChild(e)
    })
  }

  async addListToView(view, list){
    let comp = document.createElement("data-list-component")
    comp.setAttribute("listid", list.id)
    view.appendChild(comp)
  }

  async newList(){
    let title = await promptDialog("Enter list title")
    if(!title) return;
    let list = await api.post("lists", {title})
    this.addListToView(this.shadowRoot.getElementById("lists"), list)
  }

  async export(){
    if(!(await confirmDialog(`This will open a new window with a JSON file. Download that as a backup or save the URL if you need it to import into another instance.`))) return;
    let {token} = await api.get("me/token")
    window.open(`${apiURL()}/lists/export?token=${token}`)
  }

  import(){
    let dialog = this.shadowRoot.getElementById("import-dialog")
    
    showDialog(dialog, {
      show: () => this.shadowRoot.getElementById("import-bucket").focus(),
      ok: async (val) => {
        await api.post(`lists/import`, val)
        this.refreshData()
      },
      validate: (val) => 
          (val.type == "legacy" && !val.bucketId) ? "Please fill out bucket"
        : (val.type == "json" && !val.json) ? "Please fill out JSON"
        : true,
      values: () => {return {
        bucketId: this.shadowRoot.getElementById("import-bucket").value,
        type: this.shadowRoot.getElementById("import-type").value,
        json: this.shadowRoot.getElementById("import-json").value
      }},
      close: () => {
        this.shadowRoot.querySelectorAll("field-component input").forEach(e => e.value = '')
      }
    })
  }

  connectedCallback() {
    on("changed-page", elementName, this.refreshData)
  }

  disconnectedCallback() {
    off("changed-page", elementName)
  }
}

window.customElements.define(elementName, Element);
export {Element, elementName as name}
