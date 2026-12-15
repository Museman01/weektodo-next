import { profileStorage } from "../platform/workspaceProfile.js";

export default {
    get(key) {
        return JSON.parse(profileStorage.getItem(key))
    },
    set(key, obj) {
        profileStorage.setItem(key, JSON.stringify(obj));
    },
    remove(key) {
        profileStorage.removeItem(key);
    },
    clean(){
        profileStorage.clear();
    },
    as_json(){
        var values = {}, keys = profileStorage.keys(), i = keys.length;
        while (i--) {
            values[keys[i]] = profileStorage.getItem(keys[i]);
        }
        return values;
    },
    load_json(data){
        profileStorage.setItem('config',data['config'])
        profileStorage.setItem('customTodoListIds',data['customTodoListIds'])
    },
};