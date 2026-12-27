<template>
  <div class="welcome-step-content">
    <h4>{{ $t('welcome.allReady') }}</h4>
    <div class="settings-options welcome-control">
      <div class="settings-row">
        <label class="settings-row-label" for="welcome-samples">{{ $t("welcome.sampleTasks") }}</label>
        <div class="form-check form-switch settings-switch">
          <input class="form-check-input" type="checkbox" role="switch" id="welcome-samples" v-model="includeExamples" />
          <span class="settings-switch-track" aria-hidden="true"><span class="settings-switch-thumb">
            <i class="bi-check2" aria-hidden="true"></i>
          </span></span>
        </div>
      </div>
    </div>
  </div>
  <div class="d-flex btn-footer mt-3">
    <button type="button" class="btn flex-fill" @click="back"><i class="bi-chevron-double-left"></i>
      {{$t('welcome.back')}}
    </button>
    <button type="button" class="btn flex-fill" data-bs-dismiss="modal" @click="finish">{{$t('welcome.ready')}}</button>
  </div>

</template>

<script>
    import configRepository from "../../repositories/configRepository";
    import initialDataCreator from "../../helpers/initialDataCreator";

    export default {
        name: "doneView",
        data() {
            return {
                includeExamples: false
            }
        },
        methods: {
            back: function () {
                document.getElementById('welcome-3-tab').click();
            },
            finish: function () {
                this.$store.commit("updateConfig", { key: "firstTimeOpen", val: false });
                configRepository.update(this.$store.getters.config);
                if (this.includeExamples) initialDataCreator.create(this);
            }
        }
    }
</script>

