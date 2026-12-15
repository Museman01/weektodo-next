<template>
  <div class="row">
    <div class="col-md-4">
      <div class="icon-container">
        <i class="bi-check-circle"></i>
      </div>
    </div>
    <div class="col-md-8">
      <div>
        <h4> {{$t('welcome.allReady')}}</h4>
        <p>{{ $t(narrow ? 'welcome.allReadyMobile' : 'welcome.allReadyText') }}</p>
        <p class="small mb-0">{{ $t("welcome.allReadySub") }}</p>
      </div>
    </div>
  </div>
  <div class="form-check mt-3">
    <input id="welcome-samples" v-model="includeExamples" class="form-check-input" type="checkbox" />
    <label for="welcome-samples" class="form-check-label">{{ $t("welcome.sampleTasks") }}</label>
    <p class="small mb-0">{{ $t("welcome.sampleHint") }}</p>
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
                includeExamples: false,
                narrow: window.matchMedia("(max-width: 700px)").matches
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

<style scoped>

  .form-check-input {
    width: 2.8em !important;
    height: 1.4em !important;
  }

  .bi-sun {
    margin-right: 15px;
  }

  .form-check-label i {
    font-size: 2rem;
    /*margin: 5px;*/
  }

  .icon-container i {
    font-size: 6rem;
    background: -webkit-linear-gradient(180deg, rgba(89, 66, 141, 1) 0%, rgba(114, 78, 156, 1) 90%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .dark-theme .icon-container i {
    color: #f3f3f3;
    background: -webkit-linear-gradient(180deg, rgb(115, 75, 176) 0%, rgb(147, 110, 203) 90%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .icon-container {
    margin-top: 20px;
    margin-left: 20px;
  }

  .btn-footer {
    border-top: 1px solid #dee2e6;
    padding-top: 6px
  }

  .dark-theme .btn-footer {
    border-top: 1px solid #999da1;
  }

  .sub-header {
    font-size: 0.9rem;
    font-style: italic;
  }

  .sub-header i {
    margin-left: 5px;
  }


</style>