package com.ferry.service;

import com.ferry.common.TimeUtil;
import com.ferry.entity.TicketOrder;
import com.ferry.mapper.OrderMapper;
import com.ferry.mapper.ScheduleMapper;
import com.ferry.mapper.ScheduleSeatMapper;
import com.ferry.mapper.TicketMapper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 过期处理 + 班次状态推进。
 * 定时任务每分钟执行一次；getState / 下单 / 支付 / 改签等入口也会先调一次（懒过期），
 * 保证 5 分钟超时释放不依赖定时器也能生效。
 */
@Service
public class ExpiryService {
    private final OrderMapper orderMapper;
    private final TicketMapper ticketMapper;
    private final ScheduleSeatMapper scheduleSeatMapper;
    private final ScheduleMapper scheduleMapper;

    public ExpiryService(OrderMapper orderMapper, TicketMapper ticketMapper,
                         ScheduleSeatMapper scheduleSeatMapper, ScheduleMapper scheduleMapper) {
        this.orderMapper = orderMapper;
        this.ticketMapper = ticketMapper;
        this.scheduleSeatMapper = scheduleSeatMapper;
        this.scheduleMapper = scheduleMapper;
    }

    @Scheduled(fixedRate = 60000)
    @Transactional
    public void scheduledExpire() {
        // 自调用会绕过代理事务，因此定时入口本身也标注 @Transactional
        expireAndAdvance();
    }

    /** ① pending 超时订单改 cancelled、船票 cancelled、座位释放；无订单的过期锁定释放。② 班次推进。 */
    @Transactional
    public synchronized void expireAndAdvance() {
        LocalDateTime now = TimeUtil.now();
        List<TicketOrder> expired = orderMapper.findPendingExpired(now);
        for (TicketOrder order : expired) {
            orderMapper.updateStatus(order.id, "cancelled");
            ticketMapper.updateStatusByOrder(order.id, "cancelled");
            scheduleSeatMapper.releaseByOrder(order.id);
        }
        // 无订单的座位锁定过期（hold 锁 5 分钟超时）
        scheduleSeatMapper.releaseExpiredOrphanLocks(now);
        // 班次状态推进：selling 且已发船 -> departed；departed 且已到站 -> completed
        scheduleMapper.advanceToDeparted(now);
        scheduleMapper.advanceToCompleted(now);
    }
}
