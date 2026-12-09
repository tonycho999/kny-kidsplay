const langData = {
    ko: {
        langName: "한국어",
        mainTitle: "서산시 겨울테마파크 이용안내",
        menus: {
            menu1: "❄️ 이용 안내 & 요금 감면",
            menu2: "⛸️ 아이스링크 필수 준수사항",
            menu3: "⏰ 아이스링크 운영 시간표",
            menu4: "🎓 스케이트 강습 안내",
            menu5: "🛷 튜브슬라이드 안전수칙"
        },
        content1: `
            <p><strong>운영기간:</strong> 2026. 12. 25(금) ~ 2027. 2. 14(일) / 52일간</p>
            <p class="highlight">※ 2027. 1. 1(신정) 정상운영</p>
            <p class="highlight">※ 설 명절 연휴(2027. 2. 6 ~ 2. 9) 정상운영 / 설날(2. 7) 11:30 운영 시작</p>
            <p><strong>운영시간:</strong> [화,수,목,금] 10:00 ~ 18:30 / [토,일,공휴일] 10:00 ~ 20:00 (매주 월요일 휴장)</p>
            <p><strong>입장료:</strong> 무료 (시설 이용료 별도)</p>
            
            <div class="info-box">
                <strong>[시설 이용 요금] (1회차 기준, 헬멧/보호대 포함)</strong>
                <ul>
                    <li>아이스링크 스케이트: 2,000원 (피겨 스케이트 4,000원)</li>
                    <li>아이스튜브 슬라이드: 2,000원</li>
                    <li>개인장비 사용자: 1,000원</li>
                    <li>초보자용 보행기: 펭귄 2,000원 / 돌고래 3,000원</li>
                    <li>장갑 미지참 시 입장이 제한되며 매점에서 구매 가능합니다.</li>
                </ul>
            </div>

            <div class="info-box" style="border-left-color: var(--accent-color);">
                <strong>[이용요금 50% 감면 대상]</strong>
                <ul>
                    <li>국가유공자 및 등록 장애인 (동행 보호자 1인 포함)</li>
                    <li>경로우대 (65세 이상 70세 미만 50% 할인 / 70세 이상 무료)</li>
                    <li>저소득층 (기초생활수급자, 한부모가정, 차상위계층)</li>
                    <li>다문화가정 & 두 자녀 이상 가정 (서산시민 한정, 주민등록등본 지참)</li>
                    <li>우수자원봉사자</li>
                </ul>
            </div>
        `,
        content2: `
            <ol>
                <li>이용자 안전을 위해 장갑 및 안전헬멧 착용은 의무입니다.</li>
                <li>링크 내 음식물 반입 및 취식은 절대 금지됩니다.</li>
                <li>활주 방향은 반드시 화살표 방향(일방통행)을 지켜주세요.</li>
                <li>초보자는 펜스를 잡거나 바깥쪽 라인을 이용해 안전하게 타세요.</li>
                <li>넘어졌을 때는 뒤따르는 사람과의 충돌 방지를 위해 즉시 일어나야 합니다.</li>
                <li>본인 부주의로 기물이 파손된 경우에는 변상 조치됩니다.</li>
                <li>만 36개월 미만 영유아 및 미취학 아동은 보호자 동반 시에만 입장 가능합니다.</li>
            </ol>
        `,
        content3: `
            <p class="highlight">※ 기상악화 및 정빙 상황에 따라 일정은 변동될 수 있습니다.</p>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>회차</th>
                            <th>운영 시간</th>
                            <th>회차</th>
                            <th>운영 시간</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>1회</td><td>10:00 ~ 11:00</td><td>5회</td><td>16:00 ~ 17:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">정빙시간 (11:00 ~ 11:30)</td><td colspan="2" style="background:#f1f5f9;">정빙시간 (17:00 ~ 17:30)</td></tr>
                        <tr><td>2회</td><td>11:30 ~ 12:30</td><td>6회(평일마감)</td><td>17:30 ~ 18:30</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">정빙시간 (12:30 ~ 13:00)</td><td colspan="2" style="background:#f1f5f9;">정빙시간 (18:30 ~ 19:00)</td></tr>
                        <tr><td>3회</td><td>13:00 ~ 14:00</td><td>7회(연장운영)</td><td>19:00 ~ 20:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">정빙시간 (14:00 ~ 14:30)</td><td colspan="4" style="background:#f1f5f9;">※ 7회차는 토/일/공휴일만 운영</td></tr>
                        <tr><td>4회</td><td>14:30 ~ 15:30</td><td colspan="2"></td></tr>
                    </tbody>
                </table>
            </div>
            <p style="margin-top:10px;">• <strong>일일 자유이용권:</strong> 8,000원 (스케이트 + 슬라이드 무제한)</p>
            <p>• <strong>시즌 이용권(52일간):</strong> 80,000원</p>
        `,
        content4: `
            <p><strong>모집 대상:</strong> 7세 ~ 12세 이하 어린이</p>
            <p><strong>강습비:</strong> 기수별 60,000원 (장비 대여료 별도)</p>
            <p><strong>강습 기간:</strong> 각 기수별 주 4회 강습 (월~목)</p>
            
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>기수</th>
                            <th>강습 기간</th>
                            <th>시간표</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>1기</td><td>2027. 1. 5 ~ 1. 8</td><td>10:00 ~ 10:50 (초급)</td></tr>
                        <tr><td>2기</td><td>2027. 1. 12 ~ 1. 15</td><td>11:30 ~ 12:20 (중급)</td></tr>
                        <tr><td>3기</td><td>2027. 1. 19 ~ 1. 22</td><td>14:30 ~ 15:20 (중급)</td></tr>
                        <tr><td>4기</td><td>2027. 1. 26 ~ 1. 29</td><td>16:00 ~ 16:50 (상급)</td></tr>
                    </tbody>
                </table>
            </div>
            <p class="highlight" style="font-size:0.85rem; margin-top:5px;">※ 예약 신청: 공식 홈페이지 선착순 인터넷 접수</p>
        `,
        content5: `
            <p class="highlight">⚠️ 36개월 미만 이용 제한 / 미취학 아동 보호자 동반 필수</p>
            <ul>
                <li>슬라이드 탑승 시 반드시 안전장구(헬멧, 보호대)를 착용해야 합니다.</li>
                <li>보호자가 아동을 안고 타는 동반 탑승은 절대 불가능합니다.</li>
                <li>하강이 끝난 후에는 안전요원의 안내에 따라 즉시 튜브를 가지고 신속히 이동해 주세요.</li>
                <li>슬라이드 타워 위에서 장난을 치거나 타인을 밀치는 행위는 퇴장 조치됩니다.</li>
            </ul>
        `
    },
    en: {
        langName: "English",
        mainTitle: "Seosan Winter Theme Park Information",
        menus: {
            menu1: "❄️ Facility Info & Discounts",
            menu2: "⛸️ Ice Rink Safety Regulations",
            menu3: "⏰ Ice Rink Operating Hours",
            menu4: "🎓 Skating Lessons Guide",
            menu5: "🛷 Tube Slide Safety Rules"
        },
        content1: `
            <p><strong>Period:</strong> Dec 25, 2026 (Fri) ~ Feb 14, 2027 (Sun) / 52 Days</p>
            <p class="highlight">※ Open on New Year's Day (Jan 1, 2027)</p>
            <p class="highlight">※ Open during Lunar New Year Holidays (Feb 6 ~ Feb 9). Starts at 11:30 on Lunar New Year's Day (Feb 7).</p>
            <p><strong>Hours:</strong> [Tue-Fri] 10:00 - 18:30 / [Sat, Sun, Holiday] 10:00 - 20:00 (Closed on Mondays)</p>
            <p><strong>Admission:</strong> Free (Rental/Usage fees apply)</p>
            
            <div class="info-box">
                <strong>[Usage Fees] (Per Session, Helmets & Guards included)</strong>
                <ul>
                    <li>Ice Skating: 2,000 KRW (Figure Skates: 4,000 KRW)</li>
                    <li>Ice Tube Slide: 2,000 KRW</li>
                    <li>Personal Skate Users: 1,000 KRW</li>
                    <li>Skating Aids (For Beginners): Penguin 2,000 KRW / Dolphin 3,000 KRW</li>
                    <li>Gloves are mandatory. You can buy them at the snack bar if needed.</li>
                </ul>
            </div>

            <div class="info-box" style="border-left-color: var(--accent-color);">
                <strong>[50% Discount Eligibility]</strong>
                <ul>
                    <li>National Meritorious Persons & Registered Disabled (includes 1 guardian)</li>
                    <li>Seniors (65-69 years: 50% discount / 70+ years: Free)</li>
                    <li>Low-income families</li>
                    <li>Multicultural families & Families with 2+ children (Seosan residents only, ID required)</li>
                </ul>
            </div>
        `,
        content2: `
            <ol>
                <li>For safety, wearing gloves and safety helmets is strictly mandatory.</li>
                <li>No food or drinks are allowed inside the ice rink.</li>
                <li>Please skate in the designated arrow direction only (one-way).</li>
                <li>Beginners should hold the fence or stay on the outer line.</li>
                <li>If you fall, get up immediately to avoid collision with others.</li>
                <li>Damaged property due to negligence must be compensated.</li>
                <li>Infants under 36 months and preschool kids must be accompanied by an adult.</li>
            </ol>
        `,
        content3: `
            <p class="highlight">※ Schedule is subject to change due to weather or ice cleaning.</p>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Session</th>
                            <th>Hours</th>
                            <th>Session</th>
                            <th>Hours</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>1st</td><td>10:00 ~ 11:00</td><td>5th</td><td>16:00 ~ 17:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">Ice Cleaning (11:00 ~ 11:30)</td><td colspan="2" style="background:#f1f5f9;">Ice Cleaning (17:00 ~ 17:30)</td></tr>
                        <tr><td>2nd</td><td>11:30 ~ 12:30</td><td>6th (Weekdays)</td><td>17:30 ~ 18:30</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">Ice Cleaning (12:30 ~ 13:00)</td><td colspan="2" style="background:#f1f5f9;">Ice Cleaning (18:30 ~ 19:00)</td></tr>
                        <tr><td>3rd</td><td>13:00 ~ 14:00</td><td>7th (Weekend Ext)</td><td>19:00 ~ 20:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">Ice Cleaning (14:00 ~ 14:30)</td><td colspan="4" style="background:#f1f5f9;">※ Session 7 is Saturday/Sunday/Holiday only</td></tr>
                        <tr><td>4th</td><td>14:30 ~ 15:30</td><td colspan="2"></td></tr>
                    </tbody>
                </table>
            </div>
            <p style="margin-top:10px;">• <strong>Daily Pass:</strong> 8,000 KRW (Unlimited skates & slide)</p>
            <p>• <strong>Season Pass:</strong> 80,000 KRW</p>
        `,
        content4: `
            <p><strong>Target:</strong> Children aged 7 to 12 years</p>
            <p><strong>Fee:</strong> 60,000 KRW per term (Equipment rental excluded)</p>
            <p><strong>Schedule:</strong> 4 lessons per week (Mon - Thu)</p>
            
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Term</th>
                            <th>Date Period</th>
                            <th>Lesson Time</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>Term 1</td><td>Jan 5 ~ Jan 8, 2027</td><td>10:00 ~ 10:50 (Beginner)</td></tr>
                        <tr><td>Term 2</td><td>Jan 12 ~ Jan 15, 2027</td><td>11:30 ~ 12:20 (Intermediate)</td></tr>
                        <tr><td>Term 3</td><td>Jan 19 ~ Jan 22, 2027</td><td>14:30 ~ 15:20 (Intermediate)</td></tr>
                        <tr><td>Term 4</td><td>Jan 26 ~ Jan 29, 2027</td><td>16:00 ~ 16:50 (Advanced)</td></tr>
                    </tbody>
                </table>
            </div>
        `,
        content5: `
            <p class="highlight">⚠️ Children under 36 months are not allowed / Preschoolers require a guardian</p>
            <ul>
                <li>Helmets and safety guards are mandatory on the tube slide.</li>
                <li>Riding with a child on your lap is strictly prohibited.</li>
                <li>After landing, quickly move out of the slide zone following staff instructions.</li>
                <li>Rough play or pushing on the slide tower will result in immediate removal.</li>
            </ul>
        `
    },
    zh: {
        langName: "中文 (Chinese)",
        mainTitle: "瑞山市冬季主题公园指南",
        menus: {
            menu1: "❄️ 设施信息与门票优惠",
            menu2: "⛸️ 滑冰场安全守则",
            menu3: "⏰ 滑冰场运营时间表",
            menu4: "🎓 滑冰培训班指南",
            menu5: "🛷 雪地油圈（滑梯）安全须知"
        },
        content1: `
            <p><strong>运营期间:</strong> 2026年12月25日（周五）~ 2027年2月14日（周日）/ 52天</p>
            <p class="highlight">※ 2027年1月1日（元旦）正常营业</p>
            <p class="highlight">※ 春节假期（2月6日~2月9日）正常营业。大年初一（2月7日）11:30开始营业。</p>
            <p><strong>营业时间:</strong> [周二至周五] 10:00 ~ 18:30 / [周六、周日、法定节假日] 10:00 ~ 20:00（每周一闭馆）</p>
            <p><strong>入场费:</strong> 免费（器材租赁等费用另计）</p>
            
            <div class="info-box">
                <strong>[设施收费标准]（按场次收费，含头盔和护具）</strong>
                <ul>
                    <li>滑冰鞋租赁: 2,000韩元（花样滑冰鞋: 4,000韩元）</li>
                    <li>雪地滑梯: 2,000韩元</li>
                    <li>自带装备者: 1,000韩元</li>
                    <li>初学者学步器: 企鹅 2,000韩元 / 海豚 3,000韩元</li>
                    <li>滑冰必须佩戴手套，未带者可在小卖部购买。</li>
                </ul>
            </div>
        `,
        content2: `
            <ol>
                <li>为了安全，进入滑冰场必须佩戴手套和安全头盔。</li>
                <li>滑冰区内严禁携带任何食物和饮料。</li>
                <li>请务必按照指示箭头单向滑行，禁止逆行。</li>
                <li>初学者请扶住外侧围栏或在最外侧滑行道上滑行。</li>
                <li>摔倒后请务必立刻站起来，防止与后方人员发生碰撞。</li>
                <li>因个人疏忽导致设施损坏时，需照价赔偿。</li>
            </ol>
        `,
        content3: `
            <p class="highlight">※ 时间表可能会因天气恶劣或冰面整修而有所调整。</p>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>场次</th>
                            <th>时间</th>
                            <th>场次</th>
                            <th>时间</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>第1场</td><td>10:00 ~ 11:00</td><td>第5场</td><td>16:00 ~ 17:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">冰面整理 (11:00 ~ 11:30)</td><td colspan="2" style="background:#f1f5f9;">冰面整理 (17:00 ~ 17:30)</td></tr>
                        <tr><td>第2场</td><td>11:30 ~ 12:30</td><td>第6场(工作日)</td><td>17:30 ~ 18:30</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">冰面整理 (12:30 ~ 13:00)</td><td colspan="2" style="background:#f1f5f9;">冰面整理 (18:30 ~ 19:00)</td></tr>
                        <tr><td>第3场</td><td>13:00 ~ 14:00</td><td>第7场(周末延时)</td><td>19:00 ~ 20:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">冰面整理 (14:00 ~ 14:30)</td><td colspan="4" style="background:#f1f5f9;">※ 第7场仅在周六、周日、节假日运营</td></tr>
                    </tbody>
                </table>
            </div>
        `,
        content4: `
            <p><strong>培训对象:</strong> 7岁至12岁儿童</p>
            <p><strong>培训费:</strong> 每期 60,000韩元（不含装备租借费）</p>
            <p><strong>授课时间:</strong> 每周4天（周一至周四）</p>
        `,
        content5: `
            <p class="highlight">⚠️ 未满36个月儿童禁止乘坐 / 学龄前儿童必须由家长陪同</p>
            <ul>
                <li>乘坐雪地滑梯时必须佩戴头盔和护具。</li>
                <li>严禁家长抱着孩子同坐一个雪地油圈。</li>
                <li>滑行到达终点后，请遵循工作人员指挥快速带上油圈离开滑道。</li>
                <li>在滑梯顶部平台上嬉戏打闹、推搡他人将被责令出场。</li>
            </ul>
        `
    },
    ja: {
        langName: "日本語 (Japanese)",
        mainTitle: "瑞山市ウィンターテーマパークご利用案内",
        menus: {
            menu1: "❄️ ご利用案内＆料金割引",
            menu2: "⛸️ スケート場安全ルール",
            menu3: "⏰ スケート場運営時間表",
            menu4: "🎓 スケート講習会のご案内",
            menu5: "🛷 チューブスライド安全規則"
        },
        content1: `
            <p><strong>運営期間:</strong> 2026. 12. 25(金) ~ 2027. 2. 14(日) / 52日間</p>
            <p class="highlight">※ 2027. 1. 1(元日)は通常営業</p>
            <p class="highlight">※ 旧正月連休(2027. 2. 6 ~ 2. 9)通常営業 / 旧正月当日(2. 7)は11:30にオープン</p>
            <p><strong>営業時間:</strong> [火~金] 10:00 ~ 18:30 / [土・日・祝] 10:00 ~ 20:00 (毎週月曜休館)</p>
            <p><strong>入場料:</strong> 無料 (スケート靴等のレンタル料は別途)</p>
            
            <div class="info-box">
                <strong>[利用料金] (1回、ヘルメット/プロテクター含む)</strong>
                <ul>
                    <li>スケート靴レンタル: 2,000ウォン (フィギュア用 4,000ウォン)</li>
                    <li>アイスチューブスライド: 2,000ウォン</li>
                    <li>個人用スケート靴持参者: 1,000ウォン</li>
                    <li>初心者向け補助具: ペンギン 2,000ウォン / イルカ 3,000ウォン</li>
                    <li>手袋の着用が必須です(お持ちでない場合は売店で購入可能です)。</li>
                </ul>
            </div>
        `,
        content2: `
            <ol>
                <li>安全のため、手袋とヘルメットの着用を義務付けています。</li>
                <li>滑走エリア内での飲食は固くお断りいたします。</li>
                <li>滑走方向は必ず矢印の方向（一方通行）を守ってください。</li>
                <li>初心者は手すりを掴むか、外側のレーンを安全に滑走してください。</li>
                <li>転倒した際は、後続者との衝突を防ぐため、速やかに立ち上がってください。</li>
                <li>不注意により施設を破損した場合は、実費を弁償していただきます。</li>
            </ol>
        `,
        content3: `
            <p class="highlight">※ 天候や氷の整氷状況により、時間が変更になる場合があります。</p>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>回次</th>
                            <th>時間</th>
                            <th>回次</th>
                            <th>時間</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>第1回</td><td>10:00 ~ 11:00</td><td>第5回</td><td>16:00 ~ 17:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">整氷時間 (11:00 ~ 11:30)</td><td colspan="2" style="background:#f1f5f9;">整氷時間 (17:00 ~ 17:30)</td></tr>
                        <tr><td>第2回</td><td>11:30 ~ 12:30</td><td>第6回(平日終了)</td><td>17:30 ~ 18:30</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">整氷時間 (12:30 ~ 13:00)</td><td colspan="2" style="background:#f1f5f9;">整氷時間 (18:30 ~ 19:00)</td></tr>
                        <tr><td>第3回</td><td>13:00 ~ 14:00</td><td>第7回(週末延長)</td><td>19:00 ~ 20:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">整氷時間 (14:00 ~ 14:30)</td><td colspan="4" style="background:#f1f5f9;">※ 第7回は土/日/祝日のみ運営</td></tr>
                    </tbody>
                </table>
            </div>
        `,
        content4: `
            <p><strong>対象:</strong> 7歳 ~ 12歳のお子様</p>
            <p><strong>受講料:</strong> 1期間につき 60,000ウォン (用具レンタル代別)</p>
            <p><strong>講습日程:</strong> 週4回 (月曜〜木曜)</p>
        `,
        content5: `
            <p class="highlight">⚠️ 36ヶ月未満の乳幼児は利用不可 / 未就学児は保護者の同伴必須</p>
            <ul>
                <li>チューブスライド利用時は必ずヘルメットとプロテクターを着用してください。</li>
                <li>保護者がお子様を抱っこして一緒に滑走することは絶対にできません。</li>
                <li>滑走終了後は、係員の指示に従い速やかにチューブを持って移動してください。</li>
                <li>タワーの上での危険行為や他人を押す行為は、即時退場処分となります。</li>
            </ul>
        `
    },
    vi: {
        langName: "Tiếng Việt (Vietnamese)",
        mainTitle: "Hướng Dẫn Công Viên Mùa Đông Seosan",
        menus: {
            menu1: "❄️ Hướng Dẫn Sử Dụng & Miễn Giảm",
            menu2: "⛸️ Quy Tắc An Toàn Sân Trượt Băng",
            menu3: "⏰ Lịch Trình Hoạt Động Sân Băng",
            menu4: "🎓 Thông Tin Lớp Học Trượt Băng",
            menu5: "🛷 Quy Tắc An Toàn Máng Trượt Phao"
        },
        content1: `
            <p><strong>Thời gian hoạt động:</strong> 25/12/2026 (Thứ Sáu) ~ 14/02/2027 (Chủ Nhật) / Tổng cộng 52 ngày</p>
            <p class="highlight">※ Hoạt động bình thường vào ngày Tết Dương Lịch (01/01/2027)</p>
            <p class="highlight">※ Hoạt động bình thường suốt kỳ nghỉ Tết Nguyên Đán (06/02 ~ 09/02). Riêng ngày mùng 1 Tết (07/02) bắt đầu mở cửa từ 11:30.</p>
            <p><strong>Giờ hoạt động:</strong> [Thứ Ba - Thứ Sáu] 10:00 ~ 18:30 / [Thứ Bảy, Chủ Nhật, Ngày lễ] 10:00 ~ 20:00 (Nghỉ Thứ Hai hàng tuần)</p>
            <p><strong>Vé vào cửa:</strong> Miễn phí (Phí thuê trang thiết bị tính riêng)</p>
            
            <div class="info-box">
                <strong>[Phí Sử Dụng Thiết Bị] (Theo ca, đã bao gồm mũ bảo hiểm và bảo hộ)</strong>
                <ul>
                    <li>Thuê giày trượt băng: 2,000 KRW (Giày trượt nghệ thuật: 4,000 KRW)</li>
                    <li>Máng trượt phao băng: 2,000 KRW</li>
                    <li>Người dùng thiết bị cá nhân: 1,000 KRW</li>
                    <li>Khung tập đi cho người mới: Chim cánh cụt 2,000 KRW / Cá heo 3,000 KRW</li>
                    <li>Bắt buộc phải đeo găng tay (có thể mua tại quầy căng tin).</li>
                </ul>
            </div>
        `,
        content2: `
            <ol>
                <li>Để đảm bảo an toàn, tất cả người chơi bắt buộc phải đeo găng tay và đội mũ bảo hiểm.</li>
                <li>Tuyệt đối cấm mang đồ ăn, thức uống vào khu vực sân trượt băng.</li>
                <li>Vui lòng di chuyển theo đúng hướng mũi tên chỉ dẫn (một chiều).</li>
                <li>Người mới tập nên bám vào rào chắn hoặc di chuyển ở đường trượt ngoài cùng.</li>
                <li>Khi bị ngã, hãy nhanh chóng đứng dậy để tránh va chạm với người đi sau.</li>
                <li>Bất kỳ tổn hại tài sản nào do sơ suất cá nhân đều phải bồi thường.</li>
            </ol>
        `,
        content3: `
            <p class="highlight">※ Lịch trình có thể thay đổi tùy thuộc vào điều kiện thời tiết hoặc lịch dọn sân băng.</p>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Ca trượt</th>
                            <th>Giờ hoạt động</th>
                            <th>Ca trượt</th>
                            <th>Giờ hoạt động</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>Ca 1</td><td>10:00 ~ 11:00</td><td>Ca 5</td><td>16:00 ~ 17:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">Làm mịn băng (11:00 ~ 11:30)</td><td colspan="2" style="background:#f1f5f9;">Làm mịn băng (17:00 ~ 17:30)</td></tr>
                        <tr><td>Ca 2</td><td>11:30 ~ 12:30</td><td>Ca 6 (Ngày thường)</td><td>17:30 ~ 18:30</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">Làm mịn băng (12:30 ~ 13:00)</td><td colspan="2" style="background:#f1f5f9;">Làm mịn băng (18:30 ~ 19:00)</td></tr>
                        <tr><td>Ca 3</td><td>13:00 ~ 14:00</td><td>Ca 7 (Cuối tuần kéo dài)</td><td>19:00 ~ 20:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">Làm mịn băng (14:00 ~ 14:30)</td><td colspan="4" style="background:#f1f5f9;">※ Ca 7 chỉ hoạt động vào Thứ Bảy, Chủ Nhật, Ngày lễ</td></tr>
                    </tbody>
                </table>
            </div>
        `,
        content4: `
            <p><strong>Đối tượng:</strong> Trẻ em từ 7 đến 12 tuổi</p>
            <p><strong>Học phí:</strong> 60,000 KRW mỗi khóa (Không bao gồm phí thuê dụng cụ)</p>
            <p><strong>Lịch học:</strong> 4 buổi/tuần (Thứ Hai đến Thứ Năm)</p>
        `,
        content5: `
            <p class="highlight">⚠️ Không dành cho trẻ dưới 36 tháng tuổi / Trẻ mẫu giáo bắt buộc phải có phụ huynh đi cùng</p>
            <ul>
                <li>Bắt buộc đội mũ bảo hiểm và đeo bảo hộ khi chơi máng trượt phao.</li>
                <li>Tuyệt đối cấm phụ huynh ôm con trượt cùng trên một phao.</li>
                <li>Sau khi hạ cánh, nhanh chóng ôm phao di chuyển ra ngoài theo hướng dẫn của nhân viên.</li>
                <li>Mọi hành vi đùa nghịch, xô đẩy trên tháp máng trượt sẽ bị mời ra khỏi sân ngay lập tức.</li>
            </ul>
        `
    },
    th: {
        langName: "ไทย (Thai)",
        mainTitle: "ข้อมูลสวนสนุกฤดูหนาวเมืองซอซาน",
        menus: {
            menu1: "❄️ คู่มือการใช้งานและส่วนลด",
            menu2: "⛸️ กฎระเบียบความปลอดภัยลานสเก็ต",
            menu3: "⏰ ตารางเวลาลานสเก็ตน้ำแข็ง",
            menu4: "🎓 แนะนำหลักสูตรเรียนสเก็ต",
            menu5: "🛷 กฎความปลอดภัยสไลเดอร์ห่วงยาง"
        },
        content1: `
            <p><strong>ระยะเวลาเปิดทำการ:</strong> 25 ธ.ค. 2026 (ศุกร์) ~ 14 ก.พ. 2027 (อาทิตย์) / รวม 52 วัน</p>
            <p class="highlight">※ เปิดให้บริการตามปกติในวันปีใหม่ (1 ม.ค. 2027)</p>
            <p class="highlight">※ เปิดให้บริการตามปกติในช่วงเทศกาลซอลลัล (6 ก.พ. ~ 9 ก.พ.) / วันซอลลัล (7 ก.พ.) เริ่มเปิดเวลา 11:30 น.</p>
            <p><strong>เวลาทำการ:</strong> [อังคาร-ศุกร์] 10:00 ~ 18:30 น. / [เสาร์ อาทิตย์ วันหยุดราชการ] 10:00 ~ 20:00 น. (ปิดทุกวันจันทร์)</p>
            <p><strong>ค่าเข้าชม:</strong> ฟรี (ค่าเช่าอุปกรณ์แยกต่างหาก)</p>
            
            <div class="info-box">
                <strong>[ค่าธรรมเนียมอุปกรณ์] (ต่อรอบ รวมถึงหมวกนิรภัยและอุปกรณ์ป้องกัน)</strong>
                <ul>
                    <li>เช่ารองเท้าสเก็ต: 2,000 วอน (สเก็ตลีลา: 4,000 วอน)</li>
                    <li>สไลเดอร์ห่วงยางหิมะ: 2,000 วอน</li>
                    <li>ผู้ใช้อุปกรณ์ส่วนตัว: 1,000 วอน</li>
                    <li>อุปกรณ์ช่วยเดินสำหรับผู้เริ่มต้น: นกเพนกวิน 2,000 วอน / โลมา 3,000 วอน</li>
                    <li>จำเป็นต้องสวมถุงมือ (สามารถหาซื้อได้ที่ร้านขายของชำหากไม่ได้เตรียมมา)</li>
                </ul>
            </div>
        `,
        content2: `
            <ol>
                <li>เพื่อความปลอดภัยของผู้เล่น จำเป็นต้องสวมถุงมือและหมวกกันน็อกทุกครั้ง</li>
                <li>ห้ามนำอาหารและเครื่องดื่มเข้ามาในบริเวณลานสเก็ตเด็ดขาด</li>
                <li>โปรดสไลด์ตามทิศทางลูกศรที่กำหนดไว้เท่านั้น (เดินรถทางเดียว)</li>
                <li>สำหรับผู้เริ่มต้น โปรดจับราวเกาะด้านนอกหรือใช้เลนนอกสุด</li>
                <li>หากล้ม โปรดลุกขึ้นทันทีเพื่อป้องกันการชนกับผู้ที่ตามมาด้านหลัง</li>
                <li>ความเสียหายใดๆ ต่อทรัพย์สินอันเนื่องมาจากความประมาทเลินเล่อส่วนบุคคลจะต้องได้รับค่าชดเชย</li>
            </ol>
        `,
        content3: `
            <p class="highlight">※ ตารางเวลาอาจมีการเปลี่ยนแปลงขึ้นอยู่กับสภาพอากาศหรือช่วงเวลาปรับพื้นผิวน้ำแข็ง</p>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>รอบที่</th>
                            <th>เวลา</th>
                            <th>รอบที่</th>
                            <th>เวลา</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td>รอบ 1</td><td>10:00 ~ 11:00</td><td>รอบ 5</td><td>16:00 ~ 17:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">ปรับผิวน้ำแข็ง (11:00 ~ 11:30)</td><td colspan="2" style="background:#f1f5f9;">ปรับผิวน้ำแข็ง (17:00 ~ 17:30)</td></tr>
                        <tr><td>รอบ 2</td><td>11:30 ~ 12:30</td><td>รอบ 6 (วันธรรมดา)</td><td>17:30 ~ 18:30</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">ปรับผิวน้ำแข็ง (12:30 ~ 13:00)</td><td colspan="2" style="background:#f1f5f9;">ปรับผิวน้ำแข็ง (18:30 ~ 19:00)</td></tr>
                        <tr><td>รอบ 3</td><td>13:00 ~ 14:00</td><td>รอบ 7 (วันหยุด)</td><td>19:00 ~ 20:00</td></tr>
                        <tr><td colspan="2" style="background:#f1f5f9;">ปรับผิวน้ำแข็ง (14:00 ~ 14:30)</td><td colspan="4" style="background:#f1f5f9;">※ รอบที่ 7 เปิดเฉพาะวันเสาร์ อาทิตย์ และวันหยุดราชการเท่านั้น</td></tr>
                    </tbody>
                </table>
            </div>
        `,
        content4: `
            <p><strong>กลุ่มเป้าหมาย:</strong> เด็กอายุ 7 ถึง 12 ปี</p>
            <p><strong>ค่าธรรมเนียมการเรียน:</strong> 60,000 วอนต่อหลักสูตร (ไม่รวมค่าเช่าอุปกรณ์)</p>
            <p><strong>ตารางเรียน:</strong> 4 ครั้งต่อสัปดาห์ (วันจันทร์ถึงวันพฤหัสบดี)</p>
        `,
        content5: `
            <p class="highlight">⚠️ เด็กอายุต่ำกว่า 36 เดือนห้ามใช้บริการ / เด็กก่อนวัยเรียนต้องมีผู้ปกครองดูแลอย่างใกล้ชิด</p>
            <ul>
                <li>ต้องสวมหมวกนิรภัยและอุปกรณ์ป้องกันก่อนเข้าเล่นสไลเดอร์ห่วงยาง</li>
                <li>ห้ามผู้ปกครองอุ้มเด็กนั่งซ้อนบนห่วงยางเดียวกันโดยเด็ดขาด</li>
                <li>หลังจากสไลด์ลงมาถึงพื้นแล้ว โปรดรีบนำห่วงยางขยับออกตามคำแนะนำของเจ้าหน้าที่</li>
                <li>การเล่นรุนแรงหรือผลักกันบนหอคอยสไลเดอร์จะถูกเชิญออกทันที</li>
            </ul>
        `
    }
};
