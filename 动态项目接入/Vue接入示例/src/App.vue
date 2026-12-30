<script setup>
import { ref } from 'vue'
import artwork from './art.svg'

const booked = ref(location.hash === '#booked')
</script>

<template>
  <main :data-ui-state="booked ? 'booked' : 'choose'">
    <img class="art" :src="artwork" alt="" />
    <div class="brand">山丘果集</div>
    <div class="batch">BASKET　/　03</div>
    <div class="eyebrow">周日限定 · 产地直达</div>
    <h1 data-ui-id="title" data-ui-name="活动标题">初冬蜜橘小箱</h1>
    <div class="copy">{{ booked ? '已经为你留好一箱，周日见。' : '薄皮多汁，来自山坡上的小果园。' }}</div>
    <section>
      <b>¥ 39</b><small>每箱 2.5 kg</small><span>周日 10:00 自取</span>
      <button class="reserve" data-ui-id="reserve" data-ui-name="预约按钮"
              type="button" @click="booked = !booked">
        {{ booked ? '取消预约' : '预约这一箱' }}
      </button>
    </section>
  </main>
</template>

<style>
*{box-sizing:border-box}
body{margin:0;font-family:"Microsoft YaHei",sans-serif;color:#21392f;background:#ecefe9}
</style>

<style scoped>
main{width:390px;max-width:100%;height:660px;background:#f8f5ed;position:relative;margin:auto;overflow:hidden}
.art{position:absolute;inset:0;width:100%;pointer-events:none}
.brand{position:absolute;left:24px;top:25px;font-size:19px;font-weight:bold}
.batch{position:absolute;right:24px;top:30px;font:bold 12px monospace;color:#586454}
.eyebrow{position:absolute;top:312px;left:24px;color:#994d26;font-size:14px;font-weight:bold}
h1{position:absolute;top:343px;left:24px;margin:0;font-size:29px}
.copy{position:absolute;left:24px;top:389px;color:#526358;font-size:14px}
section{position:absolute;left:24px;right:24px;top:432px;background:#ebe8dc;padding:18px;height:188px;border-radius:19px}
section b{font-size:26px}
section small{display:block;color:#415949;margin-top:4px}
section span{position:absolute;right:19px;top:42px;font-size:14px}
.reserve {
  position:absolute;
  left:16px;
  bottom:20px;
  width:calc(100% - 32px);
  height:62px;
  border:none;
  cursor:pointer;
  border-radius:6px;
  font-size:18px;
  --action-color:#225948;
  background-color:var(--action-color);
  color:white;
  font-weight:bold;
}
</style>
